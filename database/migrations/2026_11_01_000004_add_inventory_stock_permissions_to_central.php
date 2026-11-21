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

        $warehousesManage = Permission::firstOrCreate(
            ['slug' => 'inventory.warehouses.manage'],
            [
                'scope' => PermissionScope::Company,
                'module_id' => $moduleId,
                'name' => 'Gestionar Almacenes y Sedes',
                'description' => 'Crear, editar, activar y configurar almacenes y sedes físicas.',
            ]
        );

        $stockView = Permission::firstOrCreate(
            ['slug' => 'inventory.stock.view'],
            [
                'scope' => PermissionScope::Company,
                'module_id' => $moduleId,
                'name' => 'Consultar Existencias y Kardex',
                'description' => 'Visualizar existencias por almacén, semáforos de stock y movimientos de Kardex.',
            ]
        );

        $stockAdjust = Permission::firstOrCreate(
            ['slug' => 'inventory.stock.adjust'],
            [
                'scope' => PermissionScope::Company,
                'module_id' => $moduleId,
                'name' => 'Ajustar Existencias de Inventario',
                'description' => 'Registrar ajustes de inventario físico, entradas, salidas y transferencias entre almacenes.',
            ]
        );

        $adminTemplate = RoleTemplate::where('slug', 'company_admin')->first();
        if ($adminTemplate) {
            $adminTemplate->permissions()->syncWithoutDetaching([
                $warehousesManage->id,
                $stockView->id,
                $stockAdjust->id,
            ]);
        }

        $ownerTemplate = RoleTemplate::where('slug', 'company_owner')->first();
        if ($ownerTemplate) {
            $ownerTemplate->permissions()->syncWithoutDetaching([
                $warehousesManage->id,
                $stockView->id,
                $stockAdjust->id,
            ]);
        }

        $operatorTemplate = RoleTemplate::where('slug', 'company_operator')->first();
        if ($operatorTemplate) {
            $operatorTemplate->permissions()->syncWithoutDetaching([
                $stockView->id,
            ]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Permission::whereIn('slug', [
            'inventory.warehouses.manage',
            'inventory.stock.view',
            'inventory.stock.adjust',
        ])->delete();
    }
};
