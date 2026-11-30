<?php

namespace App\Console\Commands;

use App\Modules\Licensing\Services\PlatformDunningService;
use Illuminate\Console\Command;

class RunBillingDunningCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'billing:run-dunning';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Ejecuta recordatorios escalonados de cobranza B2B y suspensión automática por vencimiento de periodo de gracia';

    /**
     * Execute the console command.
     */
    public function handle(PlatformDunningService $dunningService): int
    {
        $result = $dunningService->runDunningCycle();

        $this->info(sprintf(
            'Dunning B2B ejecutado: %d recordatorio(s) preventivo(s), %d aviso(s) en mora, %d empresa(s) suspendida(s), %d omitido(s).',
            $result['reminders_sent'],
            $result['overdue_notices_sent'],
            $result['companies_suspended'],
            $result['skipped']
        ));

        return self::SUCCESS;
    }
}
