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
        Schema::connection($this->connection)->table('memberships', function (Blueprint $table) {
            $table->foreignId('default_location_id')
                ->nullable()
                ->after('is_owner')
                ->constrained('company_locations')
                ->nullOnDelete();

            $table->index(['company_id', 'default_location_id'], 'memberships_company_location_index');
        });

        Schema::connection($this->connection)->table('company_invitations', function (Blueprint $table) {
            $table->foreignId('default_location_id')
                ->nullable()
                ->after('role_ids')
                ->constrained('company_locations')
                ->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::connection($this->connection)->table('company_invitations', function (Blueprint $table) {
            $table->dropForeign(['default_location_id']);
            $table->dropColumn('default_location_id');
        });

        Schema::connection($this->connection)->table('memberships', function (Blueprint $table) {
            $table->dropIndex('memberships_company_location_index');
            $table->dropForeign(['default_location_id']);
            $table->dropColumn('default_location_id');
        });
    }
};
