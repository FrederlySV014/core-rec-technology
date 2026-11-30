<?php

namespace App\Console\Commands;

use App\Modules\Licensing\Services\PlatformBillingService;
use Illuminate\Console\Command;

class RunBillingCycleCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'billing:run-cycle {--lead-days=5 : Días de anticipación antes de cada corte para generar la factura recurrente}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Ejecuta el ciclo automático e idempotente de facturación SaaS B2B y marca comprobantes vencidos';

    /**
     * Execute the console command.
     */
    public function handle(PlatformBillingService $billingService): int
    {
        $leadDays = max(0, (int) $this->option('lead-days'));
        $result = $billingService->runAutomatedBillingCycle(actor: null, leadDays: $leadDays);

        $this->info(sprintf(
            'Corte B2B ejecutado: %d factura(s) generada(s), %d omitida(s) por periodo ya facturado, %d marcada(s) en mora.',
            $result['invoices_generated'],
            $result['skipped_existing'],
            $result['invoices_marked_overdue']
        ));

        return self::SUCCESS;
    }
}
