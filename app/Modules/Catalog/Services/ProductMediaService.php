<?php

namespace App\Modules\Catalog\Services;

use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Companies\Models\Company;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class ProductMediaService
{
    /**
     * Store an uploaded product image under the tenant-specific public directory.
     */
    public function storeImage(
        Company $company,
        Product $product,
        UploadedFile $file,
        ?string $altText = null,
        bool $isPrimary = false
    ): ProductImage {
        $hasExistingImages = ProductImage::where('product_id', $product->id)->exists();
        if (! $hasExistingImages) {
            $isPrimary = true;
        }

        $extension = $file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'jpg';
        $filename = Str::random(32).'.'.$extension;
        $directory = "companies/{$company->id}/products/{$product->id}";

        $path = $file->storeAs($directory, $filename, 'public');

        if ($isPrimary) {
            ProductImage::where('product_id', $product->id)
                ->where('is_primary', true)
                ->update(['is_primary' => false]);
        }

        $maxSortOrder = (int) ProductImage::where('product_id', $product->id)->max('sort_order');

        return ProductImage::create([
            'product_id' => $product->id,
            'file_path' => $path,
            'file_name' => $file->getClientOriginalName(),
            'file_size' => $file->getSize(),
            'mime_type' => $file->getMimeType(),
            'is_primary' => $isPrimary,
            'sort_order' => $maxSortOrder + 1,
            'alt_text' => $altText ?: $product->name,
        ]);
    }

    /**
     * Set an existing image as primary for the product.
     */
    public function setPrimaryImage(ProductImage $image): void
    {
        $image->markAsPrimary();
    }

    /**
     * Delete an image file and record, auto-promoting another image if primary was deleted.
     */
    public function deleteImage(ProductImage $image): void
    {
        $productId = $image->product_id;
        $wasPrimary = $image->is_primary;

        if (Storage::disk('public')->exists($image->file_path)) {
            Storage::disk('public')->delete($image->file_path);
        }

        $image->delete();

        if ($wasPrimary) {
            /** @var ProductImage|null $nextPrimary */
            $nextPrimary = ProductImage::where('product_id', $productId)
                ->orderBy('sort_order')
                ->orderBy('id')
                ->first();

            $nextPrimary?->update(['is_primary' => true]);
        }
    }
}
