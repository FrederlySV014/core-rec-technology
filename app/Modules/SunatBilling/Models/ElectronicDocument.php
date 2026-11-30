<?php

namespace App\Modules\SunatBilling\Models;

use App\Modules\Sales\Models\SalesNote;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\SunatBilling\Enums\BillingEnvironment;
use App\Modules\SunatBilling\Enums\BillingProvider;
use App\Modules\SunatBilling\Enums\ElectronicDocumentStatus;
use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property ElectronicDocumentType $document_type
 * @property string $series
 * @property int $correlative
 * @property string $full_number
 * @property int|null $sales_order_id
 * @property int|null $sales_note_id
 * @property int|null $related_document_id
 * @property string $customer_document_type
 * @property string|null $customer_document_number
 * @property string $customer_name
 * @property string|null $customer_address
 * @property string $currency_code
 * @property string $payment_terms
 * @property list<array{amount: float, due_date: string}>|null $installments
 * @property string $subtotal
 * @property string $tax_amount
 * @property string $total_amount
 * @property string|null $amount_in_words
 * @property BillingProvider $provider
 * @property BillingEnvironment $environment
 * @property ElectronicDocumentStatus $status
 * @property string|null $sunat_response_code
 * @property string|null $sunat_response_description
 * @property string|null $sunat_ticket
 * @property string|null $correction_reason_code
 * @property string|null $correction_reason_description
 * @property string|null $hash_cpe
 * @property string|null $xml_path
 * @property string|null $cdr_path
 * @property string|null $summary_xml_path
 * @property array<string, mixed>|null $provider_response
 * @property int $attempts_count
 * @property Carbon|null $issued_at
 * @property int|null $user_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read SalesOrder|null $salesOrder
 * @property-read SalesNote|null $salesNote
 * @property-read ElectronicDocument|null $relatedDocument
 * @property-read Collection<int, ElectronicDocumentItem> $items
 * @property-read Collection<int, ElectronicDocument> $creditNotes
 */
class ElectronicDocument extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'electronic_documents';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'document_type',
        'series',
        'correlative',
        'full_number',
        'sales_order_id',
        'sales_note_id',
        'related_document_id',
        'customer_document_type',
        'customer_document_number',
        'customer_name',
        'customer_address',
        'currency_code',
        'payment_terms',
        'installments',
        'subtotal',
        'tax_amount',
        'total_amount',
        'amount_in_words',
        'provider',
        'environment',
        'status',
        'sunat_response_code',
        'sunat_response_description',
        'sunat_ticket',
        'correction_reason_code',
        'correction_reason_description',
        'hash_cpe',
        'xml_path',
        'cdr_path',
        'summary_xml_path',
        'provider_response',
        'attempts_count',
        'issued_at',
        'user_id',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'document_type' => ElectronicDocumentType::class,
            'correlative' => 'integer',
            'sales_order_id' => 'integer',
            'sales_note_id' => 'integer',
            'related_document_id' => 'integer',
            'installments' => 'array',
            'subtotal' => 'decimal:4',
            'tax_amount' => 'decimal:4',
            'total_amount' => 'decimal:4',
            'provider' => BillingProvider::class,
            'environment' => BillingEnvironment::class,
            'status' => ElectronicDocumentStatus::class,
            'provider_response' => 'array',
            'attempts_count' => 'integer',
            'issued_at' => 'datetime',
            'user_id' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<SalesOrder, $this>
     */
    public function salesOrder(): BelongsTo
    {
        return $this->belongsTo(SalesOrder::class, 'sales_order_id');
    }

    /**
     * @return BelongsTo<SalesNote, $this>
     */
    public function salesNote(): BelongsTo
    {
        return $this->belongsTo(SalesNote::class, 'sales_note_id');
    }

    /**
     * @return BelongsTo<ElectronicDocument, $this>
     */
    public function relatedDocument(): BelongsTo
    {
        return $this->belongsTo(ElectronicDocument::class, 'related_document_id');
    }

    /**
     * @return HasMany<ElectronicDocumentItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(ElectronicDocumentItem::class, 'electronic_document_id');
    }

    /**
     * Credit notes referencing this electronic document.
     *
     * @return HasMany<ElectronicDocument, $this>
     */
    public function creditNotes(): HasMany
    {
        return $this->hasMany(self::class, 'related_document_id')
            ->where('document_type', ElectronicDocumentType::CreditNote->value);
    }
}
