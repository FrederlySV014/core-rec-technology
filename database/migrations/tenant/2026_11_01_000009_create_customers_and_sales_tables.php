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
        // 1. Directory of Commercial Customers
        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->string('document_type', 20)->default('dni'); // dni, ruc, ce, passport, other
            $table->string('document_number', 25)->nullable();
            $table->string('name', 255);
            $table->string('trade_name', 255)->nullable();
            $table->string('email', 255)->nullable();
            $table->string('phone', 50)->nullable();
            $table->string('address', 255)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index('document_number');
            $table->index('name');
            $table->index('is_active');
        });

        // Unique partial index for document_number when provided
        Schema::getConnection()->statement(
            'CREATE UNIQUE INDEX customers_doc_unique ON customers (document_type, document_number) WHERE document_number IS NOT NULL AND document_number != \'\''
        );

        // 2. Sales Orders (Counter POS / Commercial Sales)
        Schema::create('sales_orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_number', 50)->unique();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('price_list_id')->nullable()->constrained('price_lists')->nullOnDelete();
            $table->string('currency_code', 3)->default('PEN');
            $table->decimal('subtotal', 14, 4)->default(0.0000);
            $table->decimal('tax_amount', 14, 4)->default(0.0000);
            $table->decimal('total_amount', 14, 4)->default(0.0000);
            $table->string('payment_method', 50)->default('cash'); // cash, card, transfer, yape_plin, credit
            $table->string('status', 50)->default('completed'); // completed, cancelled
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('user_id')->nullable(); // Central user who processed the order
            $table->timestamps();

            $table->index(['warehouse_id', 'created_at']);
            $table->index('customer_id');
            $table->index('status');
        });

        // 3. Sales Order Items (Detail Lines)
        Schema::create('sales_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sales_order_id')->constrained('sales_orders')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('products')->restrictOnDelete();
            $table->foreignId('unit_of_measure_id')->constrained('units_of_measure')->restrictOnDelete();
            $table->string('product_sku', 100);
            $table->string('product_name', 255);
            $table->decimal('quantity', 12, 4);
            $table->decimal('unit_price', 14, 4);
            $table->decimal('subtotal', 14, 4);
            $table->decimal('tax_amount', 14, 4)->default(0.0000);
            $table->decimal('total_amount', 14, 4);
            $table->timestamps();

            $table->index(['sales_order_id', 'product_id']);
        });
    }

    /**
     * Reverse the migrations on tenant database.
     */
    public function down(): void
    {
        Schema::dropIfExists('sales_order_items');
        Schema::dropIfExists('sales_orders');
        Schema::dropIfExists('customers');
    }
};
