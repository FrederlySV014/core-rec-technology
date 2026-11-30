<?php

namespace App\Modules\Companies\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $company_id
 * @property string $name
 * @property string|null $code
 * @property string|null $sunat_establishment_code
 * @property bool $is_primary
 * @property string $address
 * @property string|null $reference
 * @property string|null $ubigeo
 * @property string|null $state_region
 * @property string|null $city_province
 * @property string|null $district
 * @property string|null $postal_code
 * @property string|null $phone
 * @property string|null $email
 * @property int|null $manager_user_id
 * @property string|null $manager_name
 * @property string|null $opening_hours
 * @property float|null $latitude
 * @property float|null $longitude
 * @property bool $is_active
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Company $company
 * @property-read User|null $manager
 */
class CompanyLocation extends Model
{
    /**
     * The database connection that should be used by the model.
     *
     * @var string
     */
    protected $connection = 'central';

    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'company_locations';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'company_id',
        'name',
        'code',
        'sunat_establishment_code',
        'is_primary',
        'address',
        'reference',
        'ubigeo',
        'state_region',
        'city_province',
        'district',
        'postal_code',
        'phone',
        'email',
        'manager_user_id',
        'manager_name',
        'opening_hours',
        'latitude',
        'longitude',
        'is_active',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'company_id' => 'integer',
            'manager_user_id' => 'integer',
            'is_primary' => 'boolean',
            'is_active' => 'boolean',
            'latitude' => 'float',
            'longitude' => 'float',
        ];
    }

    /**
     * Owning central company.
     *
     * @return BelongsTo<Company, $this>
     */
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_id');
    }

    /**
     * Optional company member assigned as branch manager.
     *
     * @return BelongsTo<User, $this>
     */
    public function manager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_user_id');
    }

    /**
     * Scope query to active locations.
     *
     * @param  Builder<CompanyLocation>  $query
     * @return Builder<CompanyLocation>
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
