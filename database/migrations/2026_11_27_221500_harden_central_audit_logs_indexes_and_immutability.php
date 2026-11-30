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
        Schema::connection($this->connection)->table('central_audit_logs', function (Blueprint $table) {
            $table->index('created_at', 'central_audit_logs_created_at_index');
            $table->index(['action', 'created_at'], 'central_audit_logs_action_created_at_index');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            CREATE OR REPLACE FUNCTION prevent_central_audit_logs_mutation()
            RETURNS trigger AS $$
            BEGIN
                IF TG_OP = 'DELETE' THEN
                    RAISE EXCEPTION 'central_audit_logs is append-only: deleting audit entries is forbidden.';
                END IF;

                IF TG_OP = 'UPDATE' THEN
                    IF NEW.id IS NOT DISTINCT FROM OLD.id
                        AND NEW.action IS NOT DISTINCT FROM OLD.action
                        AND NEW.auditable_type IS NOT DISTINCT FROM OLD.auditable_type
                        AND NEW.auditable_id IS NOT DISTINCT FROM OLD.auditable_id
                        AND NEW.ip_address IS NOT DISTINCT FROM OLD.ip_address
                        AND NEW.user_agent IS NOT DISTINCT FROM OLD.user_agent
                        AND NEW.old_values IS NOT DISTINCT FROM OLD.old_values
                        AND NEW.new_values IS NOT DISTINCT FROM OLD.new_values
                        AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
                        AND (NEW.user_id IS NULL OR NEW.user_id IS NOT DISTINCT FROM OLD.user_id)
                        AND (NEW.company_id IS NULL OR NEW.company_id IS NOT DISTINCT FROM OLD.company_id)
                    THEN
                        RETURN NEW;
                    END IF;

                    RAISE EXCEPTION 'central_audit_logs is append-only: modifying audit entries is forbidden.';
                END IF;

                RETURN NEW;
            END;
            $$ LANGUAGE plpgsql;

            DROP TRIGGER IF EXISTS trg_central_audit_logs_immutable ON central_audit_logs;

            CREATE TRIGGER trg_central_audit_logs_immutable
            BEFORE UPDATE OR DELETE ON central_audit_logs
            FOR EACH ROW
            EXECUTE FUNCTION prevent_central_audit_logs_mutation();
        SQL);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP TRIGGER IF EXISTS trg_central_audit_logs_immutable ON central_audit_logs;
            DROP FUNCTION IF EXISTS prevent_central_audit_logs_mutation();
        SQL);

        Schema::connection($this->connection)->table('central_audit_logs', function (Blueprint $table) {
            $table->dropIndex('central_audit_logs_action_created_at_index');
            $table->dropIndex('central_audit_logs_created_at_index');
        });
    }
};
