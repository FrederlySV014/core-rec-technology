<?php

namespace App\Modules\Catalog\Models;

use App\Modules\Tenancy\Models\TenantModel;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * @property int $id
 * @property int|null $parent_id
 * @property string $name
 * @property string|null $description
 * @property int $sort_order
 * @property bool $is_active
 * @property-read string $full_path
 * @property-read Category|null $parent
 * @property-read Collection<int, Category> $children
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
class Category extends TenantModel
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'categories';

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'description',
        'parent_id',
        'sort_order',
        'is_active',
    ];

    /**
     * The accessors to append to the model's array form.
     *
     * @var list<string>
     */
    protected $appends = [
        'full_path',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'parent_id' => 'integer',
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /**
     * Parent category in the hierarchy.
     *
     * @return BelongsTo<Category, $this>
     */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    /**
     * Direct children categories in the hierarchy.
     *
     * @return HasMany<Category, $this>
     */
    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')
            ->orderBy('sort_order')
            ->orderBy('name');
    }

    /**
     * Products belonging to this category.
     *
     * @return HasMany<Product, $this>
     */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class, 'category_id');
    }

    /**
     * Scope a query to only include active categories.
     *
     * @param  Builder<Category>  $query
     * @return Builder<Category>
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    /**
     * Scope a query to only include root categories (without parent).
     *
     * @param  Builder<Category>  $query
     * @return Builder<Category>
     */
    public function scopeRoots(Builder $query): Builder
    {
        return $query->whereNull('parent_id')
            ->orderBy('sort_order')
            ->orderBy('name');
    }

    /**
     * Get the canonical hierarchical path string (e.g. "Tecnología > Laptops > Gamer").
     */
    public function getFullPathAttribute(): string
    {
        $names = [];
        $current = $this;

        // Traverse up with a guard against potential infinite loops
        $visited = [];
        while ($current !== null && ! in_array($current->id, $visited, true)) {
            $visited[] = $current->id;
            array_unshift($names, $current->name);
            $current = $current->relationLoaded('parent')
                ? $current->parent
                : ($current->parent_id ? self::find($current->parent_id) : null);
        }

        return implode(' > ', $names);
    }

    /**
     * Retrieve all descendant category IDs recursively.
     *
     * @return list<int>
     */
    public function getDescendantIds(): array
    {
        $ids = [];
        $children = self::where('parent_id', $this->id)->get();

        foreach ($children as $child) {
            $ids[] = $child->id;
            $ids = array_merge($ids, $child->getDescendantIds());
        }

        return $ids;
    }
}
