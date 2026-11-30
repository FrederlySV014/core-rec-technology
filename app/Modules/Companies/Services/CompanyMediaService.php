<?php

namespace App\Modules\Companies\Services;

use App\Modules\Companies\Models\Company;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class CompanyMediaService
{
    /**
     * Store a branding or representative image on the public disk under the company's folder.
     */
    public function storeBrandingImage(Company $company, UploadedFile $file, string $slot): string
    {
        $extension = $file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'png';
        $filename = $slot.'_'.Str::random(32).'.'.strtolower($extension);
        $directory = "companies/{$company->id}/branding";

        $stored = $file->storeAs($directory, $filename, 'public');

        return is_string($stored) ? $stored : "{$directory}/{$filename}";
    }

    /**
     * Delete a previously stored branding image from the public disk if present.
     */
    public function deleteIfExists(?string $path): void
    {
        if (! is_string($path) || $path === '') {
            return;
        }

        if (Storage::disk('public')->exists($path)) {
            Storage::disk('public')->delete($path);
        }
    }
}
