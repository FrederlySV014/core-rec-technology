<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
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
        Schema::connection($this->connection)->table('platform_invoices', function (Blueprint $table): void {
            $table->string('invoice_type', 30)->default('subscription')->after('invoice_number');
            $table->string('extraordinary_category', 50)->nullable()->after('invoice_type');
            $table->date('billing_period_start')->nullable()->after('extraordinary_category');
            $table->date('billing_period_end')->nullable()->after('billing_period_start');
            $table->string('payment_source', 40)->nullable()->after('paid_at');
            $table->string('payment_gateway', 50)->nullable()->after('payment_source');
            $table->string('gateway_transaction_id', 120)->nullable()->after('payment_gateway');
            $table->string('payment_token', 64)->nullable()->unique()->after('gateway_transaction_id');
            $table->string('evidence_path', 255)->nullable()->after('payment_reference');
            $table->string('evidence_original_name', 180)->nullable()->after('evidence_path');
            $table->string('evidence_hash', 64)->nullable()->after('evidence_original_name');
            $table->foreignId('reconciled_by_user_id')
                ->nullable()
                ->after('created_by_user_id')
                ->constrained('users')
                ->nullOnDelete();
        });

        if (DB::connection($this->connection)->getDriverName() === 'pgsql') {
            DB::connection($this->connection)->statement(
                "CREATE UNIQUE INDEX platform_invoices_subscription_period_unique
                 ON platform_invoices (license_id, billing_period_start, billing_period_end)
                 WHERE invoice_type = 'subscription'
                   AND license_id IS NOT NULL
                   AND billing_period_start IS NOT NULL
                   AND billing_period_end IS NOT NULL
                   AND status <> 'voided'"
            );

            DB::connection($this->connection)->statement(
                "CREATE UNIQUE INDEX platform_invoices_manual_payment_ref_unique
                 ON platform_invoices (LOWER(payment_reference))
                 WHERE payment_source = 'manual_reconciliation'
                   AND payment_reference IS NOT NULL
                   AND status = 'paid'"
            );

            DB::connection($this->connection)->statement(
                'CREATE UNIQUE INDEX platform_invoices_gateway_tx_unique
                 ON platform_invoices (payment_gateway, gateway_transaction_id)
                 WHERE gateway_transaction_id IS NOT NULL'
            );
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::connection($this->connection)->getDriverName() === 'pgsql') {
            DB::connection($this->connection)->statement('DROP INDEX IF EXISTS platform_invoices_subscription_period_unique');
            DB::connection($this->connection)->statement('DROP INDEX IF EXISTS platform_invoices_manual_payment_ref_unique');
            DB::connection($this->connection)->statement('DROP INDEX IF EXISTS platform_invoices_gateway_tx_unique');
        }

        Schema::connection($this->connection)->table('platform_invoices', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('reconciled_by_user_id');
            $table->dropUnique(['payment_token']);
            $table->dropColumn([
                'invoice_type',
                'extraordinary_category',
                'billing_period_start',
                'billing_period_end',
                'payment_source',
                'payment_gateway',
                'gateway_transaction_id',
                'payment_token',
                'evidence_path',
                'evidence_original_name',
                'evidence_hash',
            ]);
        });
    }
};
