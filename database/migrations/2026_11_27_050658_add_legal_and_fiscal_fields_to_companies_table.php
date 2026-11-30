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
        Schema::connection($this->connection)->table('companies', function (Blueprint $table) {
            $table->string('taxpayer_type', 30)->nullable()->after('tax_id');
            $table->string('legal_entity_type', 40)->nullable()->after('taxpayer_type');
            $table->string('tax_regime', 40)->nullable()->after('legal_entity_type');
            $table->string('tax_status', 30)->nullable()->after('tax_regime');
            $table->string('tax_condition', 30)->nullable()->after('tax_status');
            $table->string('fiscal_address', 300)->nullable()->after('tax_condition');
            $table->string('ubigeo', 12)->nullable()->after('fiscal_address');
            $table->string('state_region', 100)->nullable()->after('ubigeo');
            $table->string('city_province', 100)->nullable()->after('state_region');
            $table->string('district', 100)->nullable()->after('city_province');
            $table->string('postal_code', 20)->nullable()->after('district');
            $table->string('legal_rep_doc_type', 20)->nullable()->after('postal_code');
            $table->string('legal_rep_doc_number', 30)->nullable()->after('legal_rep_doc_type');
            $table->string('legal_rep_name', 200)->nullable()->after('legal_rep_doc_number');
            $table->string('legal_rep_position', 100)->nullable()->after('legal_rep_name');
            $table->string('economic_activity', 255)->nullable()->after('legal_rep_position');
            $table->string('website_url', 255)->nullable()->after('economic_activity');
            $table->text('notes')->nullable()->after('website_url');
            $table->string('status_reason', 500)->nullable()->after('technical_provisioning_status');
            $table->jsonb('fiscal_metadata')->nullable()->after('notes');

            $table->index(['country_code', 'taxpayer_type'], 'companies_country_taxpayer_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::connection($this->connection)->table('companies', function (Blueprint $table) {
            $table->dropIndex('companies_country_taxpayer_index');
            $table->dropColumn([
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
                'status_reason',
                'fiscal_metadata',
            ]);
        });
    }
};
