<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('electronic_documents', function (Blueprint $table) {
            $table->string('payment_terms', 20)->default('contado')->after('currency_code');
            $table->jsonb('installments')->nullable()->after('payment_terms');
            $table->string('summary_xml_path', 255)->nullable()->after('cdr_path');
            $table->string('amount_in_words', 255)->nullable()->after('total_amount');
        });
    }

    public function down(): void
    {
        Schema::table('electronic_documents', function (Blueprint $table) {
            $table->dropColumn([
                'payment_terms',
                'installments',
                'summary_xml_path',
                'amount_in_words',
            ]);
        });
    }
};
