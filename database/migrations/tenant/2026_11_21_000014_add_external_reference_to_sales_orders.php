<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations on tenant database.
     */
    public function up(): void
    {
        Schema::table('sales_orders', function (Blueprint $table) {
            $table->string('source_channel', 30)->default('pos')->after('status');
            $table->string('external_reference', 100)->nullable()->after('source_channel');
            $table->index('source_channel');
        });

        Schema::getConnection()->statement(
            'CREATE UNIQUE INDEX sales_orders_external_ref_unique ON sales_orders (external_reference) WHERE external_reference IS NOT NULL AND external_reference != \'\''
        );
    }

    /**
     * Reverse the migrations on tenant database.
     */
    public function down(): void
    {
        Schema::getConnection()->statement('DROP INDEX IF EXISTS sales_orders_external_ref_unique');

        Schema::table('sales_orders', function (Blueprint $table) {
            $table->dropIndex(['source_channel']);
            $table->dropColumn(['source_channel', 'external_reference']);
        });
    }
};
