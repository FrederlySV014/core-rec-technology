<?php

use App\Http\Controllers\Api\BillingWebhookController;
use App\Modules\Storefront\Http\Controllers\StorefrontApiController;
use Illuminate\Support\Facades\Route;

Route::post('v1/webhooks/billing/{gateway}', [BillingWebhookController::class, 'handle'])
    ->middleware('throttle:120,1')
    ->name('api.webhooks.billing.handle');

Route::prefix('v1/storefront')->middleware(['throttle:120,1', 'storefront.auth'])->group(function () {
    Route::get('products', [StorefrontApiController::class, 'products'])
        ->name('api.storefront.products.index');

    Route::get('products/{sku}', [StorefrontApiController::class, 'showProduct'])
        ->name('api.storefront.products.show');

    Route::get('categories', [StorefrontApiController::class, 'categories'])
        ->name('api.storefront.categories');

    Route::get('brands', [StorefrontApiController::class, 'brands'])
        ->name('api.storefront.brands');

    Route::get('stock', [StorefrontApiController::class, 'stock'])
        ->name('api.storefront.stock');

    Route::post('orders', [StorefrontApiController::class, 'storeOrder'])
        ->name('api.storefront.orders.store');

    Route::get('orders/{externalReference}', [StorefrontApiController::class, 'showOrder'])
        ->name('api.storefront.orders.show');
});
