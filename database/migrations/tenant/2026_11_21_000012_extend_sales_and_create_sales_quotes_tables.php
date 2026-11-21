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
        // 1. Sales Quotes (Header & Detail)
        Schema::create('sales_quotes', function (Blueprint $table) {
            $table->id();
            $table->string('quote_number', 50)->unique();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('warehouse_id')->constrained('warehouses')->restrictOnDelete();
            $table->foreignId('price_list_id')->nullable()->constrained('price_lists')->nullOnDelete();
            $table->string('currency_code', 3)->default('PEN');
            $table->date('valid_until')->nullable();
            $table->string('discount_type', 20)->default('none');
            $table->decimal('discount_value', 14, 4)->default(0.0000);
            $table->decimal('discount_amount', 14, 4)->default(0.0000);
            $table->decimal('subtotal', 14, 4)->default(0.0000);
            $table->decimal('tax_amount', 14, 4)->default(0.0000);
            $table->decimal('total_amount', 14, 4)->default(0.0000);
            $table->string('status', 30)->default('sent');
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->timestamps();

            $table->index(['customer_id', 'status']);
            $table->index('created_at');
        });

        Schema::create('sales_quote_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('sales_quote_id')->constrained('sales_quotes')->cascadeOnDelete();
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

            $table->index(['sales_quote_id', 'product_id']);
        });

        // 2. Extend sales_orders with quote link, discounts, lifecycle & stock deduction tracking
        Schema::table('sales_orders', function (Blueprint $table) {
            $table->foreignId('sales_quote_id')->nullable()->after('order_number')->constrained('sales_quotes')->nullOnDelete();
            $table->string('discount_type', 20)->default('none')->after('currency_code');
            $table->decimal('discount_value', 14, 4)->default(0.0000)->after('discount_type');
            $table->decimal('discount_amount', 14, 4)->default(0.0000)->after('discount_value');
            $table->boolean('stock_deducted')->default(true)->after('status');
            $table->timestamp('confirmed_at')->nullable()->after('stock_deducted');
            $table->timestamp('cancelled_at')->nullable()->after('confirmed_at');
            $table->unsignedBigInteger('cancelled_by')->nullable()->after('cancelled_at');
            $table->text('cancellation_reason')->nullable()->after('cancelled_by');
        });

        // 3. Extend sales_order_items with tax_classification and line discounts
        Schema::table('sales_order_items', function (Blueprint $table) {
            $table->string('tax_classification', 30)->default('taxable_18')->after('product_name');
            $table->decimal('discount_percent', 8, 4)->default(0.0000)->after('unit_price');
            $table->decimal('discount_amount', 14, 4)->default(0.0000)->after('discount_percent');
        });
    }

    /**
     * Reverse the migrations on tenant database.
     */
    public function down(): void
    {
        Schema::table('sales_order_items', function (Blueprint $table) {
            $table->dropColumn(['tax_classification', 'discount_percent', 'discount_amount']);
        });

        Schema::table('sales_orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('sales_quote_id');
            $table->dropColumn([
                'discount_type',
                'discount_value',
                'discount_amount',
                'stock_deducted',
                'confirmed_at',
                'cancelled_at',
                'cancelled_by',
                'cancellation_reason',
            ]);
        });

        Schema::dropIfExists('sales_quote_items');
        Schema::dropIfExists('sales_quotes');
    }
};
