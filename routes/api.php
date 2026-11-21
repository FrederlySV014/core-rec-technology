<?php

use App\Modules\Storefront\Http\Controllers\StorefrontApiController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1/storefront')->middleware(['storefront.auth'])->group(function () {
    Route::get('products', [StorefrontApiController::class, 'products'])
        ->name('api.storefront.products.index');

    Route::get('products/{sku}', [StorefrontApiController::class, 'showProduct'])
        ->name('api.storefront.products.show');

    Route::get('stock', [StorefrontApiController::class, 'stock'])
        ->name('api.storefront.stock');

    Route::post('orders', [StorefrontApiController::class, 'storeOrder'])
        ->name('api.storefront.orders.store');

    Route::get('orders/{externalReference}', [StorefrontApiController::class, 'showOrder'])
        ->name('api.storefront.orders.show');
});
