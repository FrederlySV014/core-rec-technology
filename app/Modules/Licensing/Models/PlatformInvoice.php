<?php

namespace App\Modules\Licensing\Models;

use App\Models\User;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Enums\InvoiceType;
use App\Modules\Licensing\Enums\PaymentSource;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $company_id
 * @property int|null $license_id
 * @property string $invoice_number
 * @property InvoiceType $invoice_type
 * @property string|null $extraordinary_category
 * @property CarbonInterface|null $billing_period_start
 * @property CarbonInterface|null $billing_period_end
 * @property string $concept
 * @property string $currency_code
 * @property numeric-string|float $subtotal
 * @property numeric-string|float $tax_amount
 * @property numeric-string|float $total_amount
 * @property InvoiceStatus $status
 * @property int $dunning_level
 * @property CarbonInterface|null $last_dunning_sent_at
 * @property CarbonInterface $issued_at
 * @property CarbonInterface $due_at
 * @property CarbonInterface|null $paid_at
 * @property PaymentSource|null $payment_source
 * @property string|null $payment_gateway
 * @property string|null $gateway_transaction_id
 * @property string|null $payment_token
 * @property string|null $payment_method
 * @property string|null $payment_reference
 * @property string|null $evidence_path
 * @property string|null $evidence_original_name
 * @property string|null $evidence_hash
 * @property string|null $notes
 * @property int|null $created_by_user_id
 * @property int|null $reconciled_by_user_id
 * @property CarbonInterface|null $created_at
 * @property CarbonInterface|null $updated_at
 * @property-read Company|null $company
 * @property-read License|null $license
 * @property-read User|null $createdBy
 * @property-read User|null $reconciledBy
 */
class PlatformInvoice extends Model
{
    /**
     * Extraordinary manual billing categories allowed for SaaS operators.
     *
     * @var array<string, string>
     */
    public const EXTRAORDINARY_CATEGORIES = [
        'implementation' => 'Implementación / Puesta en marcha',
        'data_migration' => 'Migración histórica de datos',
        'training' => 'Capacitación especializada',
        'custom_development' => 'Desarrollo o integración a medida',
        'onsite_support' => 'Soporte técnico extraordinario',
        'addon_overage' => 'Excedente o paquete adicional',
        'other' => 'Otro cargo extraordinario',
    ];

    /**
     * The database connection that should be used by the model.
     *
     * @var string
     */
    protected $connection = 'central';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'company_id',
        'license_id',
        'invoice_number',
        'invoice_type',
        'extraordinary_category',
        'billing_period_start',
        'billing_period_end',
        'concept',
        'currency_code',
        'subtotal',
        'tax_amount',
        'total_amount',
        'status',
        'dunning_level',
        'last_dunning_sent_at',
        'issued_at',
        'due_at',
        'paid_at',
        'payment_source',
        'payment_gateway',
        'gateway_transaction_id',
        'payment_token',
        'payment_method',
        'payment_reference',
        'evidence_path',
        'evidence_original_name',
        'evidence_hash',
        'notes',
        'created_by_user_id',
        'reconciled_by_user_id',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'invoice_type' => InvoiceType::class,
            'billing_period_start' => 'date',
            'billing_period_end' => 'date',
            'subtotal' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'status' => InvoiceStatus::class,
            'dunning_level' => 'integer',
            'last_dunning_sent_at' => 'datetime',
            'issued_at' => 'date',
            'due_at' => 'date',
            'paid_at' => 'datetime',
            'payment_source' => PaymentSource::class,
        ];
    }

    /**
     * Company billed on this invoice.
     *
     * @return BelongsTo<Company, $this>
     */
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    /**
     * License associated with this invoice.
     *
     * @return BelongsTo<License, $this>
     */
    public function license(): BelongsTo
    {
        return $this->belongsTo(License::class);
    }

    /**
     * Platform operator who created the invoice.
     *
     * @return BelongsTo<User, $this>
     */
    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    /**
     * Platform operator who manually reconciled an offline payment.
     *
     * @return BelongsTo<User, $this>
     */
    public function reconciledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reconciled_by_user_id');
    }

    /**
     * Determine whether this invoice is past its due date while still pending.
     */
    public function isOverdue(): bool
    {
        if ($this->status === InvoiceStatus::Overdue) {
            return true;
        }

        return $this->status === InvoiceStatus::Pending && $this->due_at->isPast() && ! $this->due_at->isToday();
    }
}
