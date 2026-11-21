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
        // 1. Sales Notes (Internal non-tax sales documents)
        Schema::create('sales_notes', function (Blueprint $table) {
            $table->id();
            $table->string('note_number', 50)->unique();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('price_list_id')->nullable()->constrained('price_lists')->nullOnDelete();
            $table->string('currency_code', 3)->default('PEN');
            $table->string('discount_type', 20)->default('none');
            $table->decimal('discount_value', 14, 4)->default(0.0000);
            $table->decimal('discount_amount', 14, 4)->default(0.0000);
            $table->decimal('subtotal', 14, 4)->default(0.0000);
            $table->decimal('tax_amount', 14, 4)->default(0.0000);
            $table->decimal('total_amount', 14, 4)->default(0.0000);
            $table->string('payment_method', 50)->default('cash');
            $table->string('status', 30)->default('issued');
            $table->boolean('stock_deducted')->default(true);
            $table->timestamp('formalized_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->unsignedBigInteger('cancelled_by')->nullable();
            $table->text('cancellation_reason')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->timestamps();

            $table->index(['warehouse_id', 'status']);
            $table->index('customer_id');
            $table->index('created_at');
        });

        Schema::create('sales_note_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sales_note_id')->constrained('sales_notes')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('unit_of_measure_id')->constrained('units_of_measure')->restrictOnDelete();
            $table->string('product_sku', 100);
            $table->string('product_name', 255);
            $table->string('tax_classification', 30)->default('taxable_18');
            $table->decimal('quantity', 12, 4);
            $table->decimal('unit_price', 14, 4);
            $table->decimal('discount_percent', 8, 4)->default(0.0000);
            $table->decimal('discount_amount', 14, 4)->default(0.0000);
            $table->decimal('subtotal', 14, 4);
            $table->decimal('tax_amount', 14, 4)->default(0.0000);
            $table->decimal('total_amount', 14, 4);
            $table->timestamps();

            $table->index(['sales_note_id', 'product_id']);
        });

        // 2. Electronic Billing Settings (per company tenant)
        Schema::create('billing_settings', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 30)->default('sunat_direct');
            $table->string('environment', 20)->default('beta');
            $table->string('issuer_ruc', 20);
            $table->string('issuer_legal_name', 255);
            $table->string('issuer_trade_name', 255)->nullable();
            $table->string('issuer_address', 255)->nullable();
            $table->string('ubigeo', 10)->nullable();
            $table->string('sol_user', 100)->nullable();
            $table->text('sol_password')->nullable();
            $table->text('certificate_pem')->nullable();
            $table->text('certificate_password')->nullable();
            $table->string('pse_endpoint_url', 255)->nullable();
            $table->text('pse_api_token')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // 3. Billing Series & Correlatives
        Schema::create('billing_series', function (Blueprint $table) {
            $table->id();
            $table->string('document_type', 10); // 01, 03, 07, 08
            $table->string('series', 10)->unique(); // F001, B001, FC01, BC01
            $table->unsignedBigInteger('current_correlative')->default(0);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['document_type', 'is_active']);
        });

        // 4. Electronic Fiscal Documents (Invoices, Boletas, Credit/Debit Notes)
        Schema::create('electronic_documents', function (Blueprint $table) {
            $table->id();
            $table->string('document_type', 10); // 01, 03, 07, 08
            $table->string('series', 10);
            $table->unsignedBigInteger('correlative');
            $table->string('full_number', 30)->unique();
            $table->foreignId('sales_order_id')->nullable()->constrained('sales_orders')->nullOnDelete();
            $table->foreignId('sales_note_id')->nullable()->constrained('sales_notes')->nullOnDelete();
            $table->foreignId('related_document_id')->nullable()->constrained('electronic_documents')->nullOnDelete();
            $table->string('customer_document_type', 20)->default('other');
            $table->string('customer_document_number', 25)->nullable();
            $table->string('customer_name', 255);
            $table->string('customer_address', 255)->nullable();
            $table->string('currency_code', 3)->default('PEN');
            $table->decimal('subtotal', 14, 4)->default(0.0000);
            $table->decimal('tax_amount', 14, 4)->default(0.0000);
            $table->decimal('total_amount', 14, 4)->default(0.0000);
            $table->string('provider', 30)->default('sunat_direct');
            $table->string('environment', 20)->default('beta');
            $table->string('status', 30)->default('pending');
            $table->string('sunat_response_code', 30)->nullable();
            $table->text('sunat_response_description')->nullable();
            $table->string('sunat_ticket', 100)->nullable();
            $table->string('correction_reason_code', 10)->nullable();
            $table->text('correction_reason_description')->nullable();
            $table->string('hash_cpe', 255)->nullable();
            $table->string('xml_path', 255)->nullable();
            $table->string('cdr_path', 255)->nullable();
            $table->jsonb('provider_response')->nullable();
            $table->unsignedInteger('attempts_count')->default(0);
            $table->timestamp('issued_at')->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->timestamps();

            $table->index(['document_type', 'status']);
            $table->index('sales_order_id');
            $table->index('sales_note_id');
            $table->index('created_at');
        });

        Schema::create('electronic_document_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('electronic_document_id')->constrained('electronic_documents')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('products')->nullOnDelete();
            $table->string('product_sku', 100);
            $table->string('product_name', 255);
            $table->string('unit_code', 20)->default('NIU');
            $table->string('tax_classification', 30)->default('taxable_18');
            $table->decimal('quantity', 12, 4);
            $table->decimal('unit_price', 14, 4);
            $table->decimal('discount_amount', 14, 4)->default(0.0000);
            $table->decimal('subtotal', 14, 4);
            $table->decimal('tax_amount', 14, 4)->default(0.0000);
            $table->decimal('total_amount', 14, 4);
            $table->timestamps();

            $table->index('electronic_document_id');
        });
    }

    /**
     * Reverse the migrations on tenant database.
     */
    public function down(): void
    {
        Schema::dropIfExists('electronic_document_items');
        Schema::dropIfExists('electronic_documents');
        Schema::dropIfExists('billing_series');
        Schema::dropIfExists('billing_settings');
        Schema::dropIfExists('sales_note_items');
        Schema::dropIfExists('sales_notes');
    }
};
