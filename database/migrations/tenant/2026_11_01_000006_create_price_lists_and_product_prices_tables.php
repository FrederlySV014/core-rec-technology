<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('price_lists', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('code')->unique();
            $table->string('currency_code', 3)->default('PEN');
            $table->text('description')->nullable();
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['is_active', 'is_default']);
        });

        Schema::create('product_prices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
            $table->foreignId('price_list_id')->constrained('price_lists')->cascadeOnDelete();
            $table->decimal('min_quantity', 12, 4)->default(1.0000);
            $table->decimal('unit_price', 14, 4);
            $table->timestamps();

            $table->unique(['product_id', 'price_list_id', 'min_quantity'], 'uq_prod_price_list_qty');
            $table->index(['price_list_id', 'min_quantity']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->string('item_type')->default('standard')->after('name');
            $table->string('tax_classification')->default('taxable_18')->after('item_type');
            $table->boolean('price_includes_tax')->default(true)->after('tax_classification');
            $table->decimal('cost_price', 14, 4)->nullable()->after('price_includes_tax');

            $table->index('item_type');
            $table->index('tax_classification');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropIndex(['item_type']);
            $table->dropIndex(['tax_classification']);
            $table->dropColumn(['item_type', 'tax_classification', 'price_includes_tax', 'cost_price']);
        });

        Schema::dropIfExists('product_prices');
        Schema::dropIfExists('price_lists');
    }
};
