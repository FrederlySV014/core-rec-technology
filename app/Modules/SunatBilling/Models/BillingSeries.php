<?php

namespace App\Modules\SunatBilling\Models;

use App\Modules\SunatBilling\Enums\ElectronicDocumentType;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property ElectronicDocumentType $document_type
 * @property string $series
 * @property int $current_correlative
 * @property bool $is_default
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class BillingSeries extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'billing_series';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'document_type',
        'series',
        'current_correlative',
        'is_default',
        'is_active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'document_type' => ElectronicDocumentType::class,
            'current_correlative' => 'integer',
            'is_default' => 'boolean',
            'is_active' => 'boolean',
        ];
    }
}
