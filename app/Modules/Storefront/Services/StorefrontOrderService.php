<?php

namespace App\Modules\Storefront\Services;

use App\Modules\Catalog\Models\PriceList;
use App\Modules\Catalog\Models\Product;
use App\Modules\Companies\Support\CountryFiscalRegistry;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Sales\Enums\DiscountType;
use App\Modules\Sales\Enums\DocumentType;
use App\Modules\Sales\Enums\PaymentMethod;
use App\Modules\Sales\Enums\SalesOrderStatus;
use App\Modules\Sales\Models\Customer;
use App\Modules\Sales\Models\SalesOrder;
use App\Modules\Sales\Services\SalesOrderService;
use App\Modules\Storefront\Models\StorefrontApiKey;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StorefrontOrderService
{
    public function __construct(
        protected SalesOrderService $salesOrderService
    ) {}

    /**
     * Ingest an external storefront order idempotently by external_reference.
     *
     * @param  array{
     *     external_reference: string,
     *     warehouse_id?: int|null,
     *     price_list_id?: int|null,
     *     payment_method?: string|null,
     *     notes?: string|null,
     *     customer: array{
     *         document_type?: string|null,
     *         document_number?: string|null,
     *         name: string,
     *         email?: string|null,
     *         phone?: string|null,
     *         address?: string|null
     *     },
     *     items: list<array{sku: string, quantity: float, unit_price?: float|null}>
     * }  $payload
     * @return array{order: SalesOrder, idempotent_replay: bool}
     *
     * @throws ValidationException
     */
    public function ingestOrder(StorefrontApiKey $apiKey, array $payload): array
    {
        $externalRef = trim($payload['external_reference']);
        $companyCurrency = CountryFiscalRegistry::currencyForCountry($apiKey->company->country_code);

        return DB::connection('tenant')->transaction(function () use ($apiKey, $payload, $externalRef, $companyCurrency): array {
            /** @var SalesOrder|null $existing */
            $existing = SalesOrder::with(['customer', 'warehouse', 'items'])
                ->where('external_reference', $externalRef)
                ->lockForUpdate()
                ->first();

            if ($existing !== null) {
                return [
                    'order' => $existing,
                    'idempotent_replay' => true,
                ];
            }

            // Resolve target warehouse
            $warehouseId = $payload['warehouse_id'] ?? $apiKey->default_warehouse_id;
            /** @var Warehouse|null $warehouse */
            $warehouse = $warehouseId !== null
                ? Warehouse::where('id', (int) $warehouseId)->where('is_active', true)->first()
                : Warehouse::where('is_active', true)->orderByDesc('is_default')->first();

            if (! $warehouse) {
                throw ValidationException::withMessages([
                    'warehouse_id' => 'No se encontró un almacén activo configurado para despachar pedidos online.',
                ]);
            }

            // Resolve price list
            $priceListId = $payload['price_list_id'] ?? $apiKey->default_price_list_id;
            /** @var PriceList|null $priceList */
            $priceList = $priceListId !== null
                ? PriceList::where('id', (int) $priceListId)->where('is_active', true)->first()
                : PriceList::where('is_active', true)->orderByDesc('is_default')->first();

            // Upsert customer
            $customer = $this->resolveOrCreateCustomer($payload['customer']);

            // Resolve products by SKU
            $itemsData = [];
            foreach ($payload['items'] as $idx => $line) {
                $sku = trim($line['sku']);
                /** @var Product|null $product */
                $product = Product::where('sku', $sku)->where('is_active', true)->first();

                if (! $product) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.sku" => "El producto con SKU '{$sku}' no existe o está inactivo.",
                    ]);
                }

                $itemsData[] = [
                    'product_id' => $product->id,
                    'quantity' => (float) $line['quantity'],
                    'unit_price' => isset($line['unit_price']) ? (float) $line['unit_price'] : null,
                ];
            }

            $paymentMethod = PaymentMethod::tryFrom((string) ($payload['payment_method'] ?? 'card')) ?? PaymentMethod::Card;

            $order = $this->salesOrderService->createOrder(
                warehouse: $warehouse,
                itemsData: $itemsData,
                customer: $customer,
                priceList: $priceList,
                paymentMethod: $paymentMethod,
                actor: null,
                notes: trim('Pedido Tienda Virtual ['.$apiKey->name."] Ref: {$externalRef}. ".($payload['notes'] ?? '')),
                discountType: DiscountType::None,
                discountValue: 0.0,
                initialStatus: SalesOrderStatus::Confirmed,
                defaultCurrency: $companyCurrency['code']
            );

            $order->update([
                'source_channel' => 'storefront_api',
                'external_reference' => $externalRef,
            ]);

            /** @var SalesOrder $fresh */
            $fresh = $order->fresh(['customer', 'warehouse', 'items']);

            return [
                'order' => $fresh,
                'idempotent_replay' => false,
            ];
        });
    }

    /**
     * @param  array{
     *     document_type?: string|null,
     *     document_number?: string|null,
     *     name: string,
     *     email?: string|null,
     *     phone?: string|null,
     *     address?: string|null
     * }  $data
     */
    protected function resolveOrCreateCustomer(array $data): Customer
    {
        $docType = DocumentType::tryFrom((string) ($data['document_type'] ?? 'dni')) ?? DocumentType::Dni;
        $docNum = isset($data['document_number']) && trim($data['document_number']) !== ''
            ? trim($data['document_number'])
            : null;

        if ($docNum !== null) {
            /** @var Customer|null $existing */
            $existing = Customer::where('document_type', $docType->value)
                ->where('document_number', $docNum)
                ->first();

            if ($existing !== null) {
                $existing->update([
                    'name' => trim($data['name']),
                    'email' => $data['email'] ?? $existing->email,
                    'phone' => $data['phone'] ?? $existing->phone,
                    'address' => $data['address'] ?? $existing->address,
                ]);

                return $existing;
            }
        }

        return Customer::create([
            'document_type' => $docType,
            'document_number' => $docNum,
            'name' => trim($data['name']),
            'email' => $data['email'] ?? null,
            'phone' => $data['phone'] ?? null,
            'address' => $data['address'] ?? null,
            'is_active' => true,
        ]);
    }
}
