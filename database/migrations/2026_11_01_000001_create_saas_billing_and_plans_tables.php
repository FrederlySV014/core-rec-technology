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
        Schema::connection($this->connection)->create('subscription_plans', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->string('code', 50)->unique();
            $table->text('description')->nullable();
            $table->string('billing_cycle', 20)->default('monthly');
            $table->string('currency_code', 3)->default('PEN');
            $table->decimal('price', 12, 2)->default(0.00);
            $table->integer('default_max_users')->default(5);
            $table->integer('default_max_branches')->default(1);
            $table->integer('default_grace_days')->default(5);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::connection($this->connection)->create('subscription_plan_modules', function (Blueprint $table) {
            $table->foreignId('subscription_plan_id')->constrained('subscription_plans')->cascadeOnDelete();
            $table->foreignId('module_id')->constrained('modules')->cascadeOnDelete();

            $table->primary(['subscription_plan_id', 'module_id']);
        });

        Schema::connection($this->connection)->table('licenses', function (Blueprint $table) {
            $table->foreignId('subscription_plan_id')
                ->nullable()
                ->after('company_id')
                ->constrained('subscription_plans')
                ->nullOnDelete();
            $table->string('billing_cycle', 20)->default('monthly')->after('plan_name');
            $table->string('currency_code', 3)->default('PEN')->after('billing_cycle');
            $table->decimal('price', 12, 2)->default(0.00)->after('currency_code');
            $table->decimal('discount_amount', 12, 2)->default(0.00)->after('price');
        });

        Schema::connection($this->connection)->create('platform_invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('license_id')->nullable()->constrained('licenses')->nullOnDelete();
            $table->string('invoice_number', 50)->unique();
            $table->string('concept', 200);
            $table->string('currency_code', 3)->default('PEN');
            $table->decimal('subtotal', 12, 2)->default(0.00);
            $table->decimal('tax_amount', 12, 2)->default(0.00);
            $table->decimal('total_amount', 12, 2)->default(0.00);
            $table->string('status', 30)->default('pending');
            $table->date('issued_at');
            $table->date('due_at');
            $table->timestampTz('paid_at')->nullable();
            $table->string('payment_method', 30)->nullable();
            $table->string('payment_reference', 100)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['company_id', 'status', 'due_at'], 'platform_invoices_company_status_due_idx');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::connection($this->connection)->dropIfExists('platform_invoices');

        Schema::connection($this->connection)->table('licenses', function (Blueprint $table) {
            $table->dropConstrainedForeignId('subscription_plan_id');
            $table->dropColumn(['billing_cycle', 'currency_code', 'price', 'discount_amount']);
        });

        Schema::connection($this->connection)->dropIfExists('subscription_plan_modules');
        Schema::connection($this->connection)->dropIfExists('subscription_plans');
    }
};
