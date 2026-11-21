<?php

namespace App\Modules\Licensing\Models;

use App\Models\User;
use App\Modules\Companies\Models\Company;
use App\Modules\Licensing\Enums\InvoiceStatus;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $company_id
 * @property int|null $license_id
 * @property string $invoice_number
 * @property string $concept
 * @property string $currency_code
 * @property numeric-string|float $subtotal
 * @property numeric-string|float $tax_amount
 * @property numeric-string|float $total_amount
 * @property InvoiceStatus $status
 * @property CarbonInterface $issued_at
 * @property CarbonInterface $due_at
 * @property CarbonInterface|null $paid_at
 * @property string|null $payment_method
 * @property string|null $payment_reference
 * @property string|null $notes
 * @property int|null $created_by_user_id
 * @property CarbonInterface|null $created_at
 * @property CarbonInterface|null $updated_at
 * @property-read Company|null $company
 * @property-read License|null $license
 * @property-read User|null $createdBy
 */
class PlatformInvoice extends Model
{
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
        'concept',
        'currency_code',
        'subtotal',
        'tax_amount',
        'total_amount',
        'status',
        'issued_at',
        'due_at',
        'paid_at',
        'payment_method',
        'payment_reference',
        'notes',
        'created_by_user_id',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:2',
            'tax_amount' => 'decimal:2',
            'total_amount' => 'decimal:2',
            'status' => InvoiceStatus::class,
            'issued_at' => 'date',
            'due_at' => 'date',
            'paid_at' => 'datetime',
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
