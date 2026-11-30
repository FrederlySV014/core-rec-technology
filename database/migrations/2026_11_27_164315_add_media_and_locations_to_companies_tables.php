<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The database connection that should be used by the migration.
     */
    protected $connection = 'central';

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::connection($this->connection)->table('companies', function (Blueprint $table) {
            $table->string('logo_path', 500)->nullable()->after('notes');
            $table->string('cover_image_path', 500)->nullable()->after('logo_path');
            $table->string('legal_rep_photo_path', 500)->nullable()->after('cover_image_path');
        });

        Schema::connection($this->connection)->create('company_locations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('name', 120);
            $table->string('code', 30)->nullable();
            $table->boolean('is_primary')->default(false);
            $table->string('address', 300);
            $table->string('reference', 255)->nullable();
            $table->string('ubigeo', 12)->nullable();
            $table->string('state_region', 100)->nullable();
            $table->string('city_province', 100)->nullable();
            $table->string('district', 100)->nullable();
            $table->string('postal_code', 20)->nullable();
            $table->string('phone', 50)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['company_id', 'is_primary'], 'company_locations_company_primary_index');
        });

        if (DB::connection($this->connection)->getDriverName() === 'pgsql') {
            DB::connection($this->connection)->statement(
                'CREATE UNIQUE INDEX company_locations_one_primary_per_company ON company_locations (company_id) WHERE is_primary = true'
            );
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::connection($this->connection)->dropIfExists('company_locations');

        Schema::connection($this->connection)->table('companies', function (Blueprint $table) {
            $table->dropColumn([
                'logo_path',
                'cover_image_path',
                'legal_rep_photo_path',
            ]);
        });
    }
};
