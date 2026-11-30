<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Models\PlatformInvoice;
use Inertia\Inertia;
use Inertia\Response;

class InvoiceCheckoutController extends Controller
{
    /**
     * Display the public B2B checkout portal for a specific invoice payment token.
     */
    public function show(string $paymentToken): Response
    {
        $invoice = PlatformInvoice::query()
            ->where('payment_token', $paymentToken)
            ->with([
                'company:id,legal_name,trade_name,tax_id_type,tax_id,slug',
                'license:id,license_key,plan_name',
            ])
            ->firstOrFail();

        $effectiveStatus = $invoice->isOverdue()
            ? InvoiceStatus::Overdue->value
            : $invoice->status->value;

        return Inertia::render('billing/checkout', [
            'invoice' => [
                'invoice_number' => $invoice->invoice_number,
                'invoice_type' => $invoice->invoice_type->value,
                'concept' => $invoice->concept,
                'currency_code' => $invoice->currency_code,
                'subtotal' => (float) $invoice->subtotal,
                'tax_amount' => (float) $invoice->tax_amount,
                'total_amount' => (float) $invoice->total_amount,
                'status' => $effectiveStatus,
                'issued_at' => $invoice->issued_at->toDateString(),
                'due_at' => $invoice->due_at->toDateString(),
                'billing_period_start' => $invoice->billing_period_start?->toDateString(),
                'billing_period_end' => $invoice->billing_period_end?->toDateString(),
                'paid_at' => $invoice->paid_at?->toIso8601String(),
                'payment_gateway' => $invoice->payment_gateway,
                'payment_method' => $invoice->payment_method,
                'payment_reference' => $invoice->payment_reference,
                'payment_token' => $invoice->payment_token,
                'company' => $invoice->company ? [
                    'legal_name' => $invoice->company->legal_name,
                    'trade_name' => $invoice->company->trade_name,
                    'tax_id_type' => $invoice->company->tax_id_type,
                    'tax_id' => $invoice->company->tax_id,
                    'slug' => $invoice->company->slug,
                ] : null,
                'license' => $invoice->license ? [
                    'license_key' => $invoice->license->license_key,
                    'plan_name' => $invoice->license->plan_name,
                ] : null,
            ],
        ]);
    }
}
