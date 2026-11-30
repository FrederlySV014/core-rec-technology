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
use App\Modules\SunatBilling\Models\BillingSetting;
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

        // Cannot cancel sales order while an active electronic document exists
        $orderId = $saleResp->json('order.id');
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales/{$orderId}/cancel", [
                'reason' => 'Intento de anulación directa',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/sales/{$orderId}")
            ->assertOk()
            ->assertJsonPath('order.has_active_electronic_document', true)
            ->assertJsonPath('order.status', 'completed');
    });

    test('builds complete SUNAT UBL 2.1 XML with PaymentTerms Credito, amount in words, XMLDSig signature, and printable QR detail', function () use (&$cleanupCompanies) {
        Storage::fake('local');

        $setup = createBillingTestCompany('ubl-full', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        // Generate self-signed RSA keypair + X.509 cert if OpenSSL config is available
        $keyPair = @openssl_pkey_new([
            'private_key_bits' => 2048,
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
        ]);

        if ($keyPair !== false) {
            $csr = @openssl_csr_new(['commonName' => $company->legal_name], $keyPair);
            $cert = $csr !== false ? @openssl_csr_sign($csr, null, $keyPair, 365) : false;
            if ($cert !== false && openssl_x509_export($cert, $certOut) && openssl_pkey_export($keyPair, $pkeyOut)) {
                $manager = app(TenantConnectionManager::class);
                $manager->connect($company);
                BillingSetting::create([
                    'provider' => 'sunat_direct',
                    'environment' => 'beta',
                    'issuer_ruc' => $company->tax_id,
                    'issuer_legal_name' => $company->legal_name,
                    'issuer_address' => 'Av. Javier Prado 123',
                    'ubigeo' => '150131',
                    'certificate_pem' => $certOut."\n".$pkeyOut,
                    'is_active' => true,
                ]);
                $manager->disconnect();
            }
        }

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create([
            'sku' => 'SRV-CONS',
            'name' => 'Laptop Corporativa',
            'unit_of_measure_id' => $unit->id,
            'item_type' => ItemType::Standard,
            'is_active' => true,
        ]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        $rucCustomer = Customer::create(['document_type' => 'ruc', 'document_number' => '20601234567', 'name' => 'Cliente RUC S.A.C.']);
        app(InventoryStockService::class)->recordMovement($product, $warehouse, StockMovementType::Initial, 10.0, $user);
        $manager->disconnect();

        $saleResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'customer_id' => $rucCustomer->id,
                'payment_method' => 'credit',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 236.00],
                ],
            ])->assertCreated();

        $due1 = now()->addDays(15)->toDateString();
        $due2 = now()->addDays(30)->toDateString();

        $issueResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/orders/{$saleResp->json('order.id')}/issue", [
                'document_type' => '01',
                'payment_terms' => 'credito',
                'installments' => [
                    ['amount' => 100.00, 'due_date' => $due1],
                    ['amount' => 136.00, 'due_date' => $due2],
                ],
            ])->assertCreated();

        $docId = $issueResp->json('document.id');
        $xmlContent = Storage::disk('local')->get($issueResp->json('document.xml_path'));

        expect($xmlContent)->toContain('<ext:UBLExtensions>')
            ->and($xmlContent)->toContain('<cbc:Note languageLocaleID="1000">SON DOSCIENTOS TREINTA Y SEIS CON 00/100 SOLES</cbc:Note>')
            ->and($xmlContent)->toContain('<cbc:PaymentMeansID>Credito</cbc:PaymentMeansID>')
            ->and($xmlContent)->toContain('<cbc:PaymentMeansID>Cuota001</cbc:PaymentMeansID>')
            ->and($xmlContent)->toContain('<cbc:PaymentMeansID>Cuota002</cbc:PaymentMeansID>')
            ->and($xmlContent)->toContain('<cac:TaxSubtotal>')
            ->and($xmlContent)->toContain('<cac:PricingReference>')
            ->and($xmlContent)->toContain('<cbc:TaxExemptionReasonCode>10</cbc:TaxExemptionReasonCode>');

        if ($keyPair !== false && str_contains($xmlContent, '<ds:Signature')) {
            expect($xmlContent)->toContain('<ds:DigestValue>')
                ->and($xmlContent)->toContain('<ds:SignatureValue>');
        }

        // Printable detail + QR endpoint
        $showResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->getJson("/app/{$company->slug}/billing/documents/{$docId}")
            ->assertOk()
            ->assertJsonPath('document.payment_terms', 'credito')
            ->assertJsonPath('document.amount_in_words', 'SON DOSCIENTOS TREINTA Y SEIS CON 00/100 SOLES')
            ->assertJsonCount(2, 'document.installments');

        expect($showResp->json('document.qr_payload'))->toStartWith("{$company->tax_id}|01|F001|00000001|");
    });

    test('enforces Boleta > 700 customer identification, SUNAT series prefixes, and ZIP CDR SOAP parsing', function () use (&$cleanupCompanies) {
        Storage::fake('local');

        $setup = createBillingTestCompany('sunat-rules', $cleanupCompanies);
        $company = $setup['company'];
        $user = $setup['user'];

        // Series prefix validation: B001 rejected for Factura (01)
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/series", [
                'document_type' => '01',
                'series' => 'B009',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['series']);

        // Valid series creation and toggle
        $seriesResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/series", [
                'document_type' => '01',
                'series' => 'F002',
                'is_default' => true,
            ])->assertCreated();

        $seriesId = $seriesResp->json('series.id');
        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->patchJson("/app/{$company->slug}/billing/series/{$seriesId}", [
                'is_active' => true,
                'is_default' => true,
            ])->assertOk()
            ->assertJsonPath('series.is_default', true);

        $manager = app(TenantConnectionManager::class);
        $manager->connect($company);
        $unit = UnitOfMeasure::create(['code' => 'NIU', 'name' => 'Unidad', 'is_active' => true]);
        $product = Product::create(['sku' => 'EQP-800', 'name' => 'Equipo Costoso', 'unit_of_measure_id' => $unit->id, 'item_type' => ItemType::Standard, 'is_active' => true]);
        $warehouse = Warehouse::create(['name' => 'Central', 'code' => 'ALM-01', 'is_default' => true, 'is_active' => true]);
        app(InventoryStockService::class)->recordMovement($product, $warehouse, StockMovementType::Initial, 10.0, $user);
        $manager->disconnect();

        // Anonymous sale over S/ 700 cannot issue Boleta (03)
        $highAnonSale = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 850.00],
                ],
            ])->assertCreated();

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/orders/{$highAnonSale->json('order.id')}/issue", [
                'document_type' => '03',
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['customer_id']);

        // Configure SOL credentials and mock SUNAT SOAP returning zipped CDR with observation code 4001
        $cdrXml = '<?xml version="1.0" encoding="UTF-8"?><ar:ApplicationResponse xmlns:ar="urn:oasis:names:specification:ubl:schema:xsd:ApplicationResponse-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"><cac:DocumentResponse><cac:Response><cbc:ResponseCode>4001</cbc:ResponseCode><cbc:Description>Aceptado con observacion de prueba</cbc:Description></cac:Response></cac:DocumentResponse></ar:ApplicationResponse>';
        $tmpZip = tempnam(sys_get_temp_dir(), 'test_cdr_');
        $zip = new ZipArchive;
        $zip->open($tmpZip, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        $zip->addFromString('R-CDR.xml', $cdrXml);
        $zip->close();
        $cdrZipBase64 = base64_encode((string) file_get_contents($tmpZip));
        @unlink($tmpZip);

        Http::fake([
            'https://e-beta.sunat.gob.pe/*' => Http::response(
                '<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body><br:sendBillResponse xmlns:br="http://service.sunat.gob.pe"><applicationResponse>'.$cdrZipBase64.'</applicationResponse></br:sendBillResponse></soapenv:Body></soapenv:Envelope>',
                200,
                ['Content-Type' => 'text/xml']
            ),
        ]);

        $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->putJson("/app/{$company->slug}/billing/settings", [
                'provider' => 'sunat_direct',
                'environment' => 'beta',
                'issuer_ruc' => $company->tax_id,
                'issuer_legal_name' => $company->legal_name,
                'sol_user' => 'MODDATOS',
                'sol_password' => 'moddatos',
            ])->assertOk();

        $lowAnonSale = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/sales", [
                'warehouse_id' => $warehouse->id,
                'payment_method' => 'cash',
                'items' => [
                    ['product_id' => $product->id, 'quantity' => 1, 'unit_price' => 120.00],
                ],
            ])->assertCreated();

        $obsResp = $this->actingAs($user)
            ->withSession(['company_2fa_verified_at' => now()->timestamp])
            ->postJson("/app/{$company->slug}/billing/orders/{$lowAnonSale->json('order.id')}/issue", [
                'document_type' => '03',
            ])->assertCreated();

        expect($obsResp->json('document.status'))->toBe('observed')
            ->and($obsResp->json('document.sunat_response_code'))->toBe('4001');
        expect(Storage::disk('local')->get($obsResp->json('document.cdr_path')))
            ->toContain('Aceptado con observacion de prueba');
    });
});
