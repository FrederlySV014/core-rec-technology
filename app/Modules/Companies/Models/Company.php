<?php

namespace App\Modules\Companies\Models;

use App\Modules\Access\Models\CompanyRole;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Identity\Models\CompanyInvitation;
use App\Modules\Identity\Models\Membership;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Models\CompanyDatabaseConnection;
use App\Modules\Provisioning\Models\ProvisioningLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

/**
 * @property int $id
 * @property string $legal_name
 * @property string|null $trade_name
 * @property string $country_code
 * @property string $tax_id_type
 * @property string $tax_id
 * @property string|null $taxpayer_type
 * @property string|null $legal_entity_type
 * @property string|null $tax_regime
 * @property string|null $tax_status
 * @property string|null $tax_condition
 * @property string|null $fiscal_address
 * @property string|null $ubigeo
 * @property string|null $state_region
 * @property string|null $city_province
 * @property string|null $district
 * @property string|null $postal_code
 * @property string|null $legal_rep_doc_type
 * @property string|null $legal_rep_doc_number
 * @property string|null $legal_rep_name
 * @property string|null $legal_rep_position
 * @property string|null $economic_activity
 * @property string|null $website_url
 * @property string|null $notes
 * @property string|null $logo_path
 * @property string|null $cover_image_path
 * @property string|null $legal_rep_photo_path
 * @property array<string, mixed>|null $fiscal_metadata
 * @property string $slug
 * @property string $contact_email
 * @property string|null $contact_phone
 * @property CompanyStatus $administrative_status
 * @property ProvisioningStatus $technical_provisioning_status
 * @property string|null $status_reason
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class Company extends Model
{
    use SoftDeletes;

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
        'legal_name',
        'trade_name',
        'country_code',
        'tax_id_type',
        'tax_id',
        'taxpayer_type',
        'legal_entity_type',
        'tax_regime',
        'tax_status',
        'tax_condition',
        'fiscal_address',
        'ubigeo',
        'state_region',
        'city_province',
        'district',
        'postal_code',
        'legal_rep_doc_type',
        'legal_rep_doc_number',
        'legal_rep_name',
        'legal_rep_position',
        'economic_activity',
        'website_url',
        'notes',
        'logo_path',
        'cover_image_path',
        'legal_rep_photo_path',
        'fiscal_metadata',
        'slug',
        'contact_email',
        'contact_phone',
        'administrative_status',
        'technical_provisioning_status',
        'status_reason',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'administrative_status' => CompanyStatus::class,
            'technical_provisioning_status' => ProvisioningStatus::class,
            'fiscal_metadata' => 'array',
        ];
    }

    /**
     * Fiscal identity (country_code, tax_id_type, tax_id) can only be edited normally
     * while the company is still pending, unprovisioned, and has no B2B invoices issued.
     */
    public function canEditFiscalIdentity(): bool
    {
        if ($this->administrative_status !== CompanyStatus::Pending) {
            return false;
        }

        if ($this->technical_provisioning_status !== ProvisioningStatus::Pending) {
            return false;
        }

        if ($this->databaseConnection()->exists()) {
            return false;
        }

        if ($this->platformInvoices()->exists()) {
            return false;
        }

        return true;
    }

    /**
     * Infer standardized taxpayer type from country, tax_id_type, and tax_id.
     */
    public static function inferTaxpayerType(string $countryCode, string $taxIdType, string $taxId): ?string
    {
        return CountryFiscalRegistry::validatorFor($countryCode)
            ->inferTaxpayerType($taxIdType, $taxId);
    }

    /**
     * Memberships associated with this company.
     *
     * @return HasMany<Membership, $this>
     */
    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    /**
     * Invitations associated with this company.
     *
     * @return HasMany<CompanyInvitation, $this>
     */
    public function invitations(): HasMany
    {
        return $this->hasMany(CompanyInvitation::class);
    }

    /**
     * Licenses contracted by this company.
     *
     * @return HasMany<License, $this>
     */
    public function licenses(): HasMany
    {
        return $this->hasMany(License::class);
    }

    /**
     * Platform SaaS invoices issued to this company.
     *
     * @return HasMany<PlatformInvoice, $this>
     */
    public function platformInvoices(): HasMany
    {
        return $this->hasMany(PlatformInvoice::class);
    }

    /**
     * Company-scoped roles.
     *
     * @return HasMany<CompanyRole, $this>
     */
    public function roles(): HasMany
    {
        return $this->hasMany(CompanyRole::class);
    }

    /**
     * Database connection configuration for the company's commercial database.
     *
     * @return HasOne<CompanyDatabaseConnection, $this>
     */
    public function databaseConnection(): HasOne
    {
        return $this->hasOne(CompanyDatabaseConnection::class);
    }

    /**
     * History of provisioning logs.
     *
     * @return HasMany<ProvisioningLog, $this>
     */
    public function provisioningLogs(): HasMany
    {
        return $this->hasMany(ProvisioningLog::class);
    }

    /**
     * Headquarters and operational branches registered for this company.
     *
     * @return HasMany<CompanyLocation, $this>
     */
    public function locations(): HasMany
    {
        return $this->hasMany(CompanyLocation::class)
            ->orderByDesc('is_primary')
            ->orderBy('id');
    }

    /**
     * Primary headquarters location of this company.
     *
     * @return HasOne<CompanyLocation, $this>
     */
    public function primaryLocation(): HasOne
    {
        return $this->hasOne(CompanyLocation::class)->where('is_primary', true);
    }

    /**
     * Resolve the public URL of the company's corporate logo, if uploaded.
     */
    public function logoUrl(): ?string
    {
        return is_string($this->logo_path) && $this->logo_path !== ''
            ? Storage::disk('public')->url($this->logo_path)
            : null;
    }

    /**
     * Resolve the public URL of the company's facade or institutional image, if uploaded.
     */
    public function coverImageUrl(): ?string
    {
        return is_string($this->cover_image_path) && $this->cover_image_path !== ''
            ? Storage::disk('public')->url($this->cover_image_path)
            : null;
    }

    /**
     * Resolve the public URL of the legal representative's photo, if uploaded.
     */
    public function legalRepPhotoUrl(): ?string
    {
        return is_string($this->legal_rep_photo_path) && $this->legal_rep_photo_path !== ''
            ? Storage::disk('public')->url($this->legal_rep_photo_path)
            : null;
    }
}
