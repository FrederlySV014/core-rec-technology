<?php

use App\Models\User;
use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\CompanyRole;
use App\Modules\Access\Models\Permission;
use App\Modules\Catalog\Enums\ItemType;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\UnitOfMeasure;
use App\Modules\Companies\Enums\CompanyStatus;
use App\Modules\Companies\Models\Company;
use App\Modules\Identity\Enums\MembershipStatus;
use App\Modules\Identity\Enums\UserStatus;
use App\Modules\Identity\Models\Membership;
use App\Modules\Inventory\Enums\StockMovementType;
use App\Modules\Inventory\Models\ProductStock;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Inventory\Services\InventoryStockService;
use App\Modules\Licensing\Enums\LicenseAdministrativeStatus;
use App\Modules\Licensing\Models\License;
use App\Modules\Licensing\Models\Module;
use App\Modules\Provisioning\Enums\ProvisioningStatus;
use App\Modules\Provisioning\Services\TenantProvisioningService;
use App\Modules\Sales\Models\Customer;
use App\Modules\Tenancy\Services\TenantConnectionManager;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

describe('Sales Notes, Formalization & Extensible Electronic Billing (Phase 23)', function () {
    $cleanupCompanies = [];

    beforeEach(function () {
        Artisan::call('db:seed', ['--class' => 'CentralModuleSeeder']);
        Artisan::call('db:seed', ['--class' => 'CentralPermissionSeeder']);
        Artisan::call('db:seed', ['--class' => 'CentralRoleTemplateSeeder']);
    });

    afterEach(function () use (&$cleanupCompanies) {
        $provisioner = app(TenantProvisioningService::class);
        $manager = app(TenantConnectionManager::class);
        $manager->disconnect();

        foreach ($cleanupCompanies as $company) {
            try {
                $provisioner->dropTenantDatabase($company);
                $company->forceDelete();
            } catch (Throwable) {
                // Ignore teardown errors
            }
        }
        $cleanupCompanies = [];
    });

    function createBillingTestCompany(string $suffix, array &$cleanupList, array $rolePermissions = [
        'sales.orders.view',
        'sales.orders.create',
        'sales.orders.cancel',
        'billing.invoices.view',
        'billing.invoices.issue',
        'billing.invoices.cancel',
    ]): array
    {
        $inventoryModule = Module::where('slug', 'inventory')->firstOrFail();
        $salesModule = Module::where('slug', 'sales')->firstOrFail();
        $billingModule = Module::where('slug', 'sunat_billing')->firstOrFail();

        $unique = Str::lower(Str::random(6));
        $company = Company::create([
            'legal_name' => "Billing Co {$suffix} {$unique} S.A.C.",
            'trade_name' => "Billing {$suffix}",
            'country_code' => 'PE',
            'tax_id_type' => 'RUC',
            'tax_id' => '20'.rand(100000000, 999999999),
            'slug' => "billing-{$suffix}-{$unique}",
            'contact_email' => "billing.{$suffix}.{$unique}@example.com",
            'administrative_status' => CompanyStatus::Active,
            'technical_provisioning_status' => ProvisioningStatus::Pending,
        ]);

        $cleanupList[] = $company;

        $license = License::create([
            'company_id' => $company->id,
            'license_key' => 'LIC-BIL-'.Str::upper(Str::random(8)),
            'plan_name' => 'Plan Empresarial Pro',
            'max_users' => 15,
            'starts_at' => now()->subDay(),
            'expires_at' => now()->addYear(),
            'grace_period_days' => 15,
            'administrative_status' => LicenseAdministrativeStatus::Active,
        ]);

        $license->modules()->sync([$inventoryModule->id, $salesModule->id, $billingModule->id]);

        $role = CompanyRole::create([
            'company_id' => $company->id,
            'name' => 'Billing Role',
            'slug' => 'billing_role',
            'is_system' => false,
        ]);

        $permissionIds = Permission::where('scope', PermissionScope::Company)
            ->whereIn('slug', $rolePermissions)
            ->pluck('id')
            ->all();
        $role->permissions()->sync($permissionIds);

        $provisioner = app(TenantProvisioningService::class);
        try {
            $provisioner->dropTenantDatabase($company);
        } catch (Throwable) {
        }
        $provisioner->provision($company);
        $company->refresh();

        $user = User::factory()->create([
            'status' => UserStatus::Active,
            'two_factor_secret' => encrypt('JBSWY3DPEHPK3PXP'),
            'two_factor_confirmed_at' => now(),
        ]);

        $membership = Membership::create([
            'company_id' => $company->id,
            'user_id' => $user->id,
            'status' => MembershipStatus::Active,
            'is_owner' => false,
        ]);
        $membership->assignRole($role);

        return ['company' => $company, 'user' => $user];
    }

    test('issues sales note, formalizes to electronic invoice without duplicating stock deduction, and stores UBL 2.1 XML + CDR', function () use (&$cleanupCompanies) {
        Storage::fake('local');

        $setup = createBillingTestCompany('sunat-direct', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'IMP-LASER',
            'name' => 'Impresora Láser Pro',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Almacén Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $rucCustomer = Customer::create(['document_type' => 'ruc', 'document_number' => '20601234567', 'name' => 'Empresa Compradora S.A.C.']);
        $dniCustomer = Customer::create(['document_type' => 'dni', 'document_number' => '45678912', 'name' => 'Juan Pérez']);
        app(InventoryStockService::class)->recordMovement($product, $warehouse, StockMovementType::Initial, 10.0, $user);
        $manager->disconnect();

        // 1. Issue Sales Note for 2 units -> deducts stock (10 -> 8)
        $noteResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/notes", [
                'warehouse_id' => $warehouse->id,
                'customer_id' => $rucCustomer->id,
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 2, 'unit_price' => 500.00],
                ],
            ]);

        $noteResp->assertCreated()
            ->assertJsonPath('note.note_number', 'NV-000001')
            ->assertJsonPath('note.status', 'issued');
        $noteId = $noteResp->json('note.id');

        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $product->id)->value('current_quantity'))->toBe(8.0);
        $manager->disconnect();

        // 2. Formalize Sales Note to Factura (01) via SUNAT Direct (Beta) -> MUST NOT deduct stock again
        $formResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/notes/{$noteId}/formalize", [
                'document_type' => '01',
            ]);

        $formResp->assertCreated()
            ->assertJsonPath('document.full_number', 'F001-00000001')
            ->assertJsonPath('document.status', 'accepted');

        $xmlPath = $formResp->json('document.xml_path');
        $cdrPath = $formResp->json('document.cdr_path');
        expect($xmlPath)->toContain("companies/{$company->id}/billing/")
            ->and(Storage::disk('local')->exists($xmlPath))->toBeTrue()
            ->and(Storage::disk('local')->exists($cdrPath))->toBeTrue();

        $xmlContent = Storage::disk('local')->get($xmlPath);
        expect($xmlContent)->toContain('<cbc:UBLVersionID>2.1</cbc:UBLVersionID>')
            ->and($xmlContent)->toContain('<cbc:ID>F001-00000001</cbc:ID>');

        // Verify stock is STILL 8.0 (not 6.0)
        $manager->connect($company);
        expect((float) ProductStock::where('product_id', $product->id)->value('current_quantity'))->toBe(8.0);
        $manager->disconnect();

        // 3. Cannot cancel an already formalized sales note
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/notes/{$noteId}/cancel")
            ->assertStatus(422);

        // 4. Factura (01) rejected when customer has DNI instead of 11-digit RUC
        $noteDni = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/notes", [
                'warehouse_id' => $warehouse->id,
                'customer_id' => $dniCustomer->id,
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 500.00],
                ],
            ])->assertCreated();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/notes/{$noteDni->json('note.id')}/formalize", [
                'document_type' => '01',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['customer_id']);
    });

    test('supports switching company provider to PSE/OSE REST API and emits electronic Boleta from sales order', function () use (&$cleanupCompanies) {
        Storage::fake('local');
        Http::fake([
            'https://pse.example.test/api/emit' => Http::response([
                'accepted' => true,
                'code' => '0',
                'description' => 'Boleta aceptada por PSE externo',
                'hash' => 'HASH-PSE-12345',
                'ticket' => 'TKT-9988',
            ], 200),
        ]);

        $setup = createBillingTestCompany('pse-rest', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        // Configure PSE/OSE REST provider
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$company->slug}/billing/settings", [
                'provider' => 'pse_ose_rest',
                'environment' => 'beta',
                'issuer_ruc' => $company->tax_id,
                'issuer_legal_name' => $company->legal_name,
                'pse_endpoint_url' => 'https://pse.example.test/api/emit',
                'pse_api_token' => 'secret-pse-token',
            ])->assertOk();

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'CAM-WEB',
            'name' => 'Webcam HD',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        app(InventoryStockService::class)->recordMovement($product, $warehouse, StockMovementType::Initial, 15.0, $user);
        $manager->disconnect();

        // Create direct sale
        $saleResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'yape_plin',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 120.00],
                ],
            ])->assertCreated();

        // Issue Boleta (03) via PSE/OSE REST
        $issueResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/orders/{$saleResp->json('order.id')}/issue", [
                'document_type' => '03',
            ]);

        $issueResp->assertCreated()
            ->assertJsonPath('document.full_number', 'B001-00000001')
            ->assertJsonPath('document.status', 'accepted')
            ->assertJsonPath('document.sunat_response_description', 'Boleta aceptada por PSE externo');
    });
});
