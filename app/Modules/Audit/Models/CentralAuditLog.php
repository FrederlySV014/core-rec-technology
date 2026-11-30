<?php

namespace App\Modules\Audit\Models;

use App\Models\User;
use App\Modules\Companies\Models\Company;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/**
 * @property int $id
 * @property int|null $user_id
 * @property int|null $company_id
 * @property string $action
 * @property string|null $auditable_type
 * @property string|null $auditable_id
 * @property string|null $ip_address
 * @property string|null $user_agent
 * @property array<string, mixed>|null $old_values
 * @property array<string, mixed>|null $new_values
 * @property CarbonInterface|null $created_at
 * @property-read User|null $user
 * @property-read Company|null $company
 */
class CentralAuditLog extends Model
{
    /**
     * Substring key patterns that must always be redacted inside audit JSON payloads.
     *
     * @var list<string>
     */
    public const SENSITIVE_KEY_PATTERNS = [
        'password',
        'secret',
        'secret_hash',
        'code_hash',
        'recovery_code',
        'two_factor_code',
        'two_factor_email_code',
        'remember_token',
        'access_token',
        'refresh_token',
        'api_token',
        'reset_token',
        'api_key',
        'private_key',
        'authorization',
        'cookie',
        'cvv',
        'credit_card',
    ];

    /**
     * Exact critical security/governance actions.
     *
     * @var list<string>
     */
    public const CRITICAL_ACTIONS = [
        'auth.failed_login',
        'auth.lockout',
        'auth.2fa_disabled',
        'auth.2fa_failed',
        'auth.account_closed',
        'platform.staff.access_revoked',
        'platform.invoice.voided',
        'platform.role.deleted',
        'company.ownership_transferred',
    ];

    /**
     * Exact warning security/governance actions.
     *
     * @var list<string>
     */
    public const WARNING_ACTIONS = [
        'platform.staff.access_suspended',
        'platform.staff.sessions_terminated',
        'auth.2fa_recovery_code_used',
        'auth.password_reset',
        'auth.password_changed',
        'auth.email_updated',
        'platform.audit.exported',
    ];

    /**
     * The database connection that should be used by the model.
     *
     * @var string
     */
    protected $connection = 'central';

    /**
     * Indicates if the model should be timestamped.
     *
     * @var bool
     */
    public $timestamps = false;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'user_id',
        'company_id',
        'action',
        'auditable_type',
        'auditable_id',
        'ip_address',
        'user_agent',
        'old_values',
        'new_values',
        'created_at',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'old_values' => 'array',
            'new_values' => 'array',
            'created_at' => 'datetime',
        ];
    }

    /**
     * Enforce append-only immutability, HTTP forensic capture, and sensitive data redaction.
     */
    protected static function booted(): void
    {
        static::creating(function (self $log): void {
            if ($log->created_at === null) {
                $log->created_at = now();
            }

            if (app()->bound('request') && request()->route() !== null) {
                if ($log->ip_address === null) {
                    $ip = request()->ip();
                    if (is_string($ip) && $ip !== '') {
                        $log->ip_address = substr($ip, 0, 45);
                    }
                }

                if ($log->user_agent === null) {
                    $ua = request()->userAgent();
                    if (is_string($ua) && $ua !== '') {
                        $log->user_agent = substr($ua, 0, 500);
                    }
                }
            }

            if (is_array($log->old_values)) {
                $log->old_values = static::redactSensitiveData($log->old_values);
            }

            if (is_array($log->new_values)) {
                $log->new_values = static::redactSensitiveData($log->new_values);
            }
        });

        static::updating(function (): void {
            throw new LogicException('Los registros de CentralAuditLog son estrictamente inmutables y no pueden modificarse.');
        });

        static::deleting(function (): void {
            throw new LogicException('Los registros de CentralAuditLog son estrictamente inmutables y no pueden eliminarse.');
        });
    }

    /**
     * Recursively redact sensitive key values before persisting JSONB audit payloads.
     *
     * @param  array<mixed>  $data
     * @return array<mixed>
     */
    public static function redactSensitiveData(array $data): array
    {
        $sanitized = [];

        foreach ($data as $key => $value) {
            $isSensitive = false;
            if (is_string($key)) {
                $lowerKey = strtolower($key);
                foreach (self::SENSITIVE_KEY_PATTERNS as $pattern) {
                    if (str_contains($lowerKey, $pattern)) {
                        $isSensitive = true;
                        break;
                    }
                }
            }

            if ($isSensitive) {
                $sanitized[$key] = '[REDACTED]';
            } elseif (is_array($value)) {
                $sanitized[$key] = static::redactSensitiveData($value);
            } else {
                $sanitized[$key] = $value;
            }
        }

        return $sanitized;
    }

    /**
     * Resolve severity tier ('critical' | 'warning' | 'info') for an audit action.
     */
    public static function resolveSeverity(string $action): string
    {
        if (in_array($action, self::CRITICAL_ACTIONS, true)) {
            return 'critical';
        }

        foreach (['.failed', '.revoked', '.voided', '.deleted', '.disabled', '.lockout'] as $suffix) {
            if (str_contains($action, $suffix)) {
                return 'critical';
            }
        }

        if (in_array($action, self::WARNING_ACTIONS, true)) {
            return 'warning';
        }

        foreach (['.suspended', '.terminated', '.retried', '.resent', '.corrected', '.status_changed'] as $marker) {
            if (str_contains($action, $marker)) {
                return 'warning';
            }
        }

        return 'info';
    }

    /**
     * User who performed the action.
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Company context (if applicable).
     *
     * @return BelongsTo<Company, $this>
     */
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }
}
