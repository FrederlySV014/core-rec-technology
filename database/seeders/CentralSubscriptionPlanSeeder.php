<?php

namespace Database\Seeders;

use App\Modules\Licensing\Enums\BillingCycle;
use App\Modules\Licensing\Enums\InvoiceStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Licensing\Models\PlatformInvoice;
use App\Modules\Licensing\Models\SubscriptionPlan;
use Illuminate\Database\Seeder;

class CentralSubscriptionPlanSeeder extends Seeder
{
    /**
     * Run the database seeds idempotently.
     */
    public function run(): void
    {
        $moduleIdsBySlug = Module::pluck('id', 'slug');

        $plans = [
            [
                'code' => 'starter_ecommerce',
                'name' => 'Plan Emprendedor E-Commerce',
                'description' => 'Ideal para negocios digitales en crecimiento con catálogo, inventario y ventas.',
                'billing_cycle' => BillingCycle::Monthly->value,
                'currency_code' => 'PEN',
                'price' => 149.00,
                'default_max_users' => 5,
                'default_max_branches' => 1,
                'default_grace_days' => 5,
                'is_active' => true,
                'modules' => ['core_commercial', 'inventory', 'sales', 'storefront_api'],
            ],
            [
                'code' => 'pro_comercial',
                'name' => 'Plan Empresarial Pro',
                'description' => 'Operación omnicanal completa con compras, facturación electrónica SUNAT, tienda web y analítica.',
                'billing_cycle' => BillingCycle::Monthly->value,
                'currency_code' => 'PEN',
                'price' => 349.00,
                'default_max_users' => 15,
                'default_max_branches' => 3,
                'default_grace_days' => 7,
                'is_active' => true,
                'modules' => ['core_commercial', 'inventory', 'purchases', 'sales', 'sunat_billing', 'storefront_api', 'reports'],
            ],
            [
                'code' => 'enterprise_anual',
                'name' => 'Plan Corporativo Anual Multisede',
                'description' => 'Suscripción anual corporativa con descuento incluido, múltiples almacenes/sucursales y todos los módulos.',
                'billing_cycle' => BillingCycle::Annual->value,
                'currency_code' => 'PEN',
                'price' => 3490.00,
                'default_max_users' => 50,
                'default_max_branches' => 10,
                'default_grace_days' => 15,
                'is_active' => true,
                'modules' => ['core_commercial', 'inventory', 'purchases', 'sales', 'sunat_billing', 'storefront_api', 'reports'],
            ],
        ];

        $createdPlans = [];

        foreach ($plans as $data) {
            $plan = SubscriptionPlan::updateOrCreate(
                ['code' => $data['code']],
                [
                    'name' => $data['name'],
                    'description' => $data['description'],
                    'billing_cycle' => $data['billing_cycle'],
                    'currency_code' => $data['currency_code'],
                    'price' => $data['price'],
                    'default_max_users' => $data['default_max_users'],
                    'default_max_branches' => $data['default_max_branches'],
                    'default_grace_days' => $data['default_grace_days'],
                    'is_active' => $data['is_active'],
                ]
            );

            $moduleIds = [];
            foreach ($data['modules'] as $slug) {
                if (isset($moduleIdsBySlug[$slug])) {
                    $moduleIds[] = (int) $moduleIdsBySlug[$slug];
                }
            }
            $plan->modules()->sync($moduleIds);

            $createdPlans[$data['code']] = $plan;
        }

        // Backfill demo licenses and sample invoices if demo licenses exist with price = 0
        $demoLicenses = License::with('company')->get();
        foreach ($demoLicenses as $license) {
            if ((float) $license->price <= 0.0) {
                $matchedPlan = str_contains(strtolower($license->plan_name), 'pro')
                    ? $createdPlans['pro_comercial']
                    : $createdPlans['starter_ecommerce'];

                $license->update([
                    'subscription_plan_id' => $matchedPlan->id,
                    'billing_cycle' => $matchedPlan->billing_cycle,
                    'currency_code' => 'PEN',
                    'price' => $matchedPlan->price,
                    'discount_amount' => 0.00,
                ]);
            }

            if (! PlatformInvoice::where('license_id', $license->id)->exists()) {
                $total = $license->netPrice() > 0 ? $license->netPrice() : 149.00;
                $subtotal = round($total / 1.18, 2);
                $tax = round($total - $subtotal, 2);
                $slug = $license->company->slug;

                $status = match ($slug) {
                    'gracia-store' => InvoiceStatus::Pending,
                    'vencida-store' => InvoiceStatus::Overdue,
                    default => InvoiceStatus::Paid,
                };

                PlatformInvoice::create([
                    'company_id' => $license->company_id,
                    'license_id' => $license->id,
                    'invoice_number' => sprintf('F001-%06d', $license->id),
                    'concept' => "Suscripción {$license->plan_name} ({$license->license_key})",
                    'currency_code' => $license->currency_code,
                    'subtotal' => $subtotal,
                    'tax_amount' => $tax,
                    'total_amount' => $total,
                    'status' => $status,
                    'issued_at' => $license->starts_at->toDateString(),
                    'due_at' => $status === InvoiceStatus::Overdue
                        ? now()->subDays(10)->toDateString()
                        : now()->addDays(7)->toDateString(),
                    'paid_at' => $status === InvoiceStatus::Paid ? $license->starts_at : null,
                    'payment_method' => $status === InvoiceStatus::Paid ? 'transfer' : null,
                    'payment_reference' => $status === InvoiceStatus::Paid ? 'OP-BCP-00'.$license->id.'982' : null,
                ]);
            }
        }
    }
}
