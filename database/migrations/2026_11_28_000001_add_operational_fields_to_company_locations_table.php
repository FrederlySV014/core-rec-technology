<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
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
        Schema::connection($this->connection)->table('company_locations', function (Blueprint $table) {
            $table->string('sunat_establishment_code', 10)->nullable()->after('code');
            $table->string('email', 180)->nullable()->after('phone');
            $table->foreignId('manager_user_id')
                ->nullable()
                ->after('email')
                ->constrained('users')
                ->nullOnDelete();
            $table->string('manager_name', 150)->nullable()->after('manager_user_id');
            $table->string('opening_hours', 255)->nullable()->after('manager_name');

            $table->index(['company_id', 'is_active'], 'company_locations_company_active_index');
            $table->index('manager_user_id', 'company_locations_manager_user_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::connection($this->connection)->table('company_locations', function (Blueprint $table) {
            $table->dropIndex('company_locations_company_active_index');
            $table->dropIndex('company_locations_manager_user_index');
            $table->dropForeign(['manager_user_id']);
            $table->dropColumn([
                'sunat_establishment_code',
                'email',
                'manager_user_id',
                'manager_name',
                'opening_hours',
            ]);
        });
    }
};
