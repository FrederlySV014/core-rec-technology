<?php

namespace App\Modules\SunatBilling\Models;

use App\Modules\SunatBilling\Enums\BillingEnvironment;
use App\Modules\SunatBilling\Enums\BillingProvider;
use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property BillingProvider $provider
 * @property BillingEnvironment $environment
 * @property string $issuer_ruc
 * @property string $issuer_legal_name
 * @property string|null $issuer_trade_name
 * @property string|null $issuer_address
 * @property string|null $ubigeo
 * @property string|null $sol_user
 * @property string|null $sol_password
 * @property string|null $certificate_pem
 * @property string|null $certificate_password
 * @property string|null $pse_endpoint_url
 * @property string|null $pse_api_token
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class BillingSetting extends TenantModel
{
    /**
     * @var string
     */
    protected $table = 'billing_settings';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'provider',
        'environment',
        'issuer_ruc',
        'issuer_legal_name',
        'issuer_trade_name',
        'issuer_address',
        'ubigeo',
        'sol_user',
        'sol_password',
        'certificate_pem',
        'certificate_password',
        'pse_endpoint_url',
        'pse_api_token',
        'is_active',
    ];

    /**
     * @var list<string>
     */
    protected $hidden = [
        'sol_password',
        'certificate_pem',
        'certificate_password',
        'pse_api_token',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'provider' => BillingProvider::class,
            'environment' => BillingEnvironment::class,
            'sol_password' => 'encrypted',
            'certificate_pem' => 'encrypted',
            'certificate_password' => 'encrypted',
            'pse_api_token' => 'encrypted',
            'is_active' => 'boolean',
        ];
    }
}
