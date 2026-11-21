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

        $priceManage = Permission::firstOrCreate(
            ['slug' => 'inventory.prices.manage'],
            [
                'scope' => PermissionScope::Company,
                'module_id' => $moduleId,
                'name' => 'Gestionar Listas de Precios',
                'description' => 'Crear, editar y configurar listas de precios y escalas por volumen.',
            ]
        );

        $adminTemplate = RoleTemplate::where('slug', 'company_admin')->first();
        if ($adminTemplate) {
            $adminTemplate->permissions()->syncWithoutDetaching([$priceManage->id]);
        }

        $ownerTemplate = RoleTemplate::where('slug', 'company_owner')->first();
        if ($ownerTemplate) {
            $ownerTemplate->permissions()->syncWithoutDetaching([$priceManage->id]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Permission::where('slug', 'inventory.prices.manage')->delete();
    }
};
