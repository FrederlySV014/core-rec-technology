<?php

use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\Permission;
use App\Modules\Licensing\Models\Module;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $salesModule = Module::where('slug', 'sales')->first();

        Permission::firstOrCreate(
            ['slug' => 'sales.customers.view'],
            [
                'scope' => PermissionScope::Company,
                'module_id' => $salesModule?->id,
                'name' => 'Ver Clientes Comerciales',
                'description' => 'Consultar directorio y datos de clientes de la empresa.',
            ]
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Permission::where('slug', 'sales.customers.view')->delete();
    }
};
