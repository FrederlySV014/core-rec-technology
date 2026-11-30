<?php

namespace App\Modules\Licensing\Enums;

enum PaymentSource: string
{
    case GatewayWebhook = 'gateway_webhook';
    case ManualReconciliation = 'manual_reconciliation';
}
