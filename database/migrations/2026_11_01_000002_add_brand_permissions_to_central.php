<?php

use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\RoleTemplate;
use App\Modules\Licensing\Models\Module;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $inventoryModule = Module::where('slug', 'inventory')->first();
        $moduleId = $inventoryModule?->id;

        $brandManage = Permission::firstOrCreate(
            ['slug' => 'inventory.brands.manage'],
            [
                'scope' => PermissionScope::Company,
                'module_id' => $moduleId,
                'name' => 'Gestionar Marcas',
                'description' => 'Crear, editar y activar o desactivar marcas comerciales.',
            ]
        );

        $adminTemplate = RoleTemplate::where('slug', 'company_admin')->first();
        if ($adminTemplate) {
            $adminTemplate->permissions()->syncWithoutDetaching([$brandManage->id]);
        }

        $ownerTemplate = RoleTemplate::where('slug', 'company_owner')->first();
        if ($ownerTemplate) {
            $ownerTemplate->permissions()->syncWithoutDetaching([$brandManage->id]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Permission::where('slug', 'inventory.brands.manage')->delete();
    }
};
