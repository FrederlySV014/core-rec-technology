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
        Schema::connection($this->connection)->table('platform_invoices', function (Blueprint $table) {
            $table->unsignedTinyInteger('dunning_level')->default(0)->after('status');
            $table->timestampTz('last_dunning_sent_at')->nullable()->after('dunning_level');

            $table->index(['status', 'due_at', 'dunning_level'], 'platform_invoices_dunning_lookup_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::connection($this->connection)->table('platform_invoices', function (Blueprint $table) {
            $table->dropIndex('platform_invoices_dunning_lookup_index');
            $table->dropColumn(['dunning_level', 'last_dunning_sent_at']);
        });
    }
};
