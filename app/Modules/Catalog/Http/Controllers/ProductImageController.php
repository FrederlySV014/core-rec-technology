<?php

namespace App\Modules\Catalog\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Catalog\Models\Product;
use App\Modules\Catalog\Models\ProductImage;
use App\Modules\Catalog\Services\ProductMediaService;
use App\Modules\Companies\Models\Company;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;

class ProductImageController extends Controller
{
    public function __construct(
        protected ProductMediaService $mediaService
    ) {}

    /**
     * Upload and store a new image for the specified product.
     */
    public function store(Request $request, Company $company, int|string $product): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);

        $request->validate([
            'image' => ['required', 'image', 'mimes:jpeg,jpg,png,webp,svg', 'max:5120'],
            'alt_text' => ['nullable', 'string', 'max:255'],
            'is_primary' => ['sometimes', 'boolean'],
        ], [
            'image.required' => 'Debe seleccionar un archivo de imagen.',
            'image.image' => 'El archivo seleccionado debe ser una imagen válida.',
            'image.mimes' => 'El formato debe ser JPEG, PNG, WEBP o SVG.',
            'image.max' => 'El tamaño máximo de la imagen es 5MB.',
        ]);

        /** @var UploadedFile $file */
        $file = $request->file('image');
        $altText = $request->input('alt_text');
        $isPrimary = $request->boolean('is_primary');

        $image = $this->mediaService->storeImage($company, $prod, $file, $altText, $isPrimary);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Imagen subida exitosamente.',
                'image' => [
                    'id' => $image->id,
                    'file_path' => $image->file_path,
                    'file_name' => $image->file_name,
                    'file_size' => $image->file_size,
                    'mime_type' => $image->mime_type,
                    'is_primary' => $image->is_primary,
                    'sort_order' => $image->sort_order,
                    'alt_text' => $image->alt_text,
                    'url' => $image->url,
                ],
            ], 201);
        }

        return back()->with('success', 'Imagen subida exitosamente.');
    }

    /**
     * Mark an image as the primary cover photo for the product.
     */
    public function setPrimary(Request $request, Company $company, int|string $product, int|string $image): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);

        /** @var ProductImage $img */
        $img = $prod->images()->findOrFail((int) $image);

        $this->mediaService->setPrimaryImage($img);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Imagen establecida como principal.',
            ]);
        }

        return back()->with('success', 'Imagen establecida como principal.');
    }

    /**
     * Delete an image from disk and database.
     */
    public function destroy(Request $request, Company $company, int|string $product, int|string $image): JsonResponse|RedirectResponse
    {
        /** @var Product $prod */
        $prod = Product::findOrFail((int) $product);

        /** @var ProductImage $img */
        $img = $prod->images()->findOrFail((int) $image);

        $this->mediaService->deleteImage($img);

        if ($request->wantsJson()) {
            return response()->json([
                'status' => 'ok',
                'message' => 'Imagen eliminada exitosamente.',
            ]);
        }

        return back()->with('success', 'Imagen eliminada exitosamente.');
    }
}
