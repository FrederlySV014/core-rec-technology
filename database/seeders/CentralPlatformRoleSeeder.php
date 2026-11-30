<?php

namespace Database\Seeders;

use App\Modules\Access\Enums\PermissionScope;
use App\Modules\Access\Models\Permission;
use App\Modules\Access\Models\PlatformRole;
use Illuminate\Database\Seeder;

class CentralPlatformRoleSeeder extends Seeder
{
    /**
     * Run the database seeds idempotently.
     */
    public function run(): void
    {
        $platformPermissions = Permission::where('scope', PermissionScope::Platform)->get()->keyBy('slug');

        $roles = [
            [
                'slug' => 'super_admin',
                'name' => 'Superadministrador de Plataforma',
                'description' => 'Acceso integral a todas las funciones administrativas del SaaS.',
                'permissions' => $platformPermissions->pluck('slug')->all(),
            ],
            [
                'slug' => 'support_agent',
                'name' => 'Agente de Soporte Técnico',
                'description' => 'Soporte y diagnóstico de infraestructura y aprovisionamiento.',
                'permissions' => [
                    'platform.companies.view',
                    'platform.licenses.view',
                    'platform.billing.view',
                    'platform.provisioning.view',
                    'platform.provisioning.retry',
                    'platform.audit.view',
                ],
            ],
            [
                'slug' => 'sales_operator',
                'name' => 'Operador Comercial SaaS',
                'description' => 'Gestión de clientes y emisión de licencias.',
                'permissions' => [
                    'platform.companies.view',
                    'platform.companies.manage',
                    'platform.licenses.view',
                    'platform.licenses.manage',
                    'platform.billing.view',
                    'platform.billing.manage',
                ],
            ],
            [
                'slug' => 'finance_analyst',
                'name' => 'Analista Financiero B2B',
                'description' => 'Control de planes tarifarios, facturación automática B2B y conciliación bancaria.',
                'permissions' => [
                    'platform.companies.view',
                    'platform.licenses.view',
                    'platform.billing.view',
                    'platform.billing.manage',
                    'platform.audit.view',
                ],
            ],
            [
                'slug' => 'platform_auditor',
                'name' => 'Auditor de Plataforma (Solo Lectura)',
                'description' => 'Supervisión transversal en modo lectura de empresas, licencias, finanzas, personal y bitácora.',
                'permissions' => [
                    'platform.companies.view',
                    'platform.licenses.view',
                    'platform.billing.view',
                    'platform.provisioning.view',
                    'platform.staff.view',
                    'platform.audit.view',
                ],
            ],
        ];

        foreach ($roles as $roleData) {
            $role = PlatformRole::updateOrCreate(
                ['slug' => $roleData['slug']],
                [
                    'name' => $roleData['name'],
                    'description' => $roleData['description'],
                ]
            );

            $permissionIds = [];
            foreach ($roleData['permissions'] as $slug) {
                if (isset($platformPermissions[$slug])) {
                    $permissionIds[] = $platformPermissions[$slug]->id;
                }
            }

            $role->permissions()->sync($permissionIds);
        }
    }
}
