# Sprint 7 (Cierre): API Tienda Virtual, Integración Transversal, Respaldos y Validación Integral

## 1. Objetivo del Sprint

Culminar la integración externa, la gobernanza transversal de permisos y el aseguramiento operativo de producción del sistema (Fases 25 y 26):

1. **API REST de Tienda Virtual e Integración Transversal (Fase 25):** exponer la API REST oficial del módulo `storefront_api` (`/api/v1/storefront/*`) autenticada con API keys SHA-256 por empresa para que cada cliente conecte su propia tienda virtual independiente (sincronización de productos, precios, existencias y pedidos online idempotentes), y habilitar `iam:sync-role-templates` para propagar permisos de forma idempotente hacia empresas existentes.
2. **Respaldos PostgreSQL y Validación Integral Multirrol (Fase 26 — Cierre):** implementar respaldos y restauración verificada por checksum SHA-256 con protección anti-cruce entre empresas (`db:backup-system`, `db:restore-tenant`), ejecutar pruebas integrales con los 4 roles empresariales (`company_owner`, `company_admin`, `warehouse_keeper`, `sales_cashier`) y cerrar las auditorías de calidad estática y de compilación.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID       | Título                                                               | Estructura (Como / Quiero / Para)                                                                                                                                                                                                                                                                   | Criterios de Aceptación                                                                                                                                                                                                                                                                                                                                                                             | Dependencias (ID de historias de las que depende) |
| :------- | :------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ |
| **HU48** | Gestionar credenciales API por empresa                               | **Como** Administrador de Empresa<br/>**Quiero** generar, configurar y revocar llaves API de Tienda Virtual desde el CORE<br/>**Para** conectar de forma segura la tienda virtual externa de mi empresa sin exponer credenciales de base de datos.                                                  | 1. Genera tokens API con hash SHA-256 en `central.storefront_api_keys` mostrando el secreto una sola vez.<br/>2. Permite configurar almacén y lista de precios por defecto y revocar/suspender llaves en cualquier momento.                                                                                                                                                                         | HU13, HU22, HU27                                  |
| **HU49** | Exponer API REST de catálogo, precios, stock y pedidos idempotentes  | **Como** Integrador de Tienda Virtual Externa<br/>**Quiero** consumir endpoints REST de catálogo, precios, stock y registro de pedidos online<br/>**Para** mantener sincronizada la tienda virtual con el ERP en tiempo real sin duplicar pedidos ni existencias.                                   | 1. Expone `/api/v1/storefront/products`, `/products/{sku}`, `/stock`, `POST /orders` y `GET /orders/{externalReference}`.<br/>2. Garantiza idempotencia por `external_reference` evitando duplicar pedidos ni descontar stock dos veces.<br/>3. Bloquea tokens inválidos (401), módulos no licenciados (403) y mutaciones en periodo de gracia (403), purgando la conexión tenant en `terminate()`. | HU42, HU48                                        |
| **HU50** | Sincronizar plantillas de permisos y validar operación entre módulos | **Como** Operador del Core Administrativo<br/>**Quiero** sincronizar las plantillas maestras de roles hacia empresas existentes mediante un comando idempotente<br/>**Para** habilitar permisos de nuevos módulos sin sobrescribir configuraciones personalizadas de cada empresa.                  | 1. `php artisan iam:sync-role-templates` propaga nuevos permisos de `role_templates` hacia `company_roles` sin eliminar permisos personalizados.<br/>2. Pruebas _cross-module_ acreditan flujo completo de compra, sincronización API, pedido online, facturación y consistencia de Kardex.                                                                                                         | HU11, HU39, HU45, HU49                            |
| **HU51** | Respaldar y restaurar bases PostgreSQL con integridad SHA-256        | **Como** Administrador de Infraestructura / Plataforma<br/>**Quiero** generar respaldos verificados de la base central y bases comerciales y restaurar tenants con validación de identidad<br/>**Para** garantizar continuidad de negocio y prevenir cualquier restauración cruzada entre empresas. | 1. `php artisan db:backup-system` genera respaldos `.sql` + manifiesto `.manifest.json` con SHA-256 para `central` y tenants.<br/>2. `php artisan db:restore-tenant` verifica checksum, bloquea restauración cruzada entre empresas y re-aplica privilegios DML mínimos (`rec_app_{id}`).                                                                                                           | HU12                                              |
| **HU52** | Validar operación integral multirrol y errores de integración        | **Como** Responsable de Calidad / Producto<br/>**Quiero** ejecutar una batería integral que pruebe permisos por rol, aislamiento multiempresa y resiliencia ante fallos externos<br/>**Para** certificar el cierre técnico del sistema antes de su despliegue productivo.                           | 1. Verifica matriz de permisos de los 4 roles (`company_owner`, `company_admin`, `warehouse_keeper`, `sales_cashier`).<br/>2. Verifica aislamiento estricto entre Empresa A y Empresa B.<br/>3. Verifica flujo completo compras → inventario → ventas → facturación (con fallo HTTP 503 + reintento) → consistencia matemática de Kardex.                                                           | HU36, HU39, HU46, HU49, HU51                      |

---

## 2. Tablero KANBAN (Estado Inicial — Pendientes)

- [ ] **TASK-701:** Crear migración central `2026_11_21_000010_create_storefront_api_keys_table.php` y migración tenant `2026_11_21_000014_add_external_reference_to_sales_orders.php`.
- [ ] **TASK-702:** Implementar middleware `AuthenticateStorefrontApiKey` (`TerminableMiddleware`) y registrar `routes/api.php` en `bootstrap/app.php`.
- [ ] **TASK-703:** Desarrollar `StorefrontOrderService`, `StorefrontApiController`, `StorefrontIntegrationController` y vista interna `resources/js/pages/company/integrations/storefront.tsx` + enlace en `AppSidebar`.
- [ ] **TASK-704:** Implementar `RoleTemplateSyncService` y comando `php artisan iam:sync-role-templates`.
- [ ] **TASK-705:** Implementar `DatabaseBackupService` (`backupCentral`, `backupTenant`, `verifyBackupIntegrity`, `restoreTenant`) y comandos Artisan `db:backup-system` y `db:restore-tenant`.
- [ ] **TASK-706:** Redactar pruebas integrales en `StorefrontApiIntegrationTest.php` y `EndToEndMultiRoleValidationTest.php`.
- [ ] **TASK-707:** Ejecutar auditoría final de calidad (PHPStan Nivel 7, Laravel Pint, TypeScript, Vite Plus `vp check` y `vp build`) y consolidar documentación en `docs/`.

---

## 3. Incremento del Sprint (Entregables de Software)

### 3.1 Capa de Base de Datos (Central y Tenant)

- **Migración Central:** [`2026_11_21_000010_create_storefront_api_keys_table.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/2026_11_21_000010_create_storefront_api_keys_table.php) (`storefront_api_keys` con hash SHA-256, prefijo y defaults por empresa).
- **Migración Tenant:** [`2026_11_21_000014_add_external_reference_to_sales_orders.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000014_add_external_reference_to_sales_orders.php) (`source_channel` y `external_reference` único parcial en `sales_orders`).

### 3.2 Lógica de Negocio, API REST, IAM y Respaldos

- **API Storefront (`app/Modules/Storefront`):** [`AuthenticateStorefrontApiKey.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Http/Middleware/AuthenticateStorefrontApiKey.php), [`StorefrontOrderService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Storefront/Services/StorefrontOrderService.php), [`StorefrontApiController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Storefront/Http/Controllers/StorefrontApiController.php), [`StorefrontIntegrationController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Storefront/Http/Controllers/StorefrontIntegrationController.php) y [`routes/api.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/routes/api.php).
- **Sincronización IAM:** [`RoleTemplateSyncService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Access/Services/RoleTemplateSyncService.php) y [`SyncRoleTemplatesCommand.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Console/Commands/SyncRoleTemplatesCommand.php).
- **Respaldo y Restauración PostgreSQL:** [`DatabaseBackupService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/DatabaseBackupService.php), [`BackupSystemCommand.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Console/Commands/BackupSystemCommand.php) y [`RestoreTenantCommand.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Console/Commands/RestoreTenantCommand.php).

### 3.3 Vista Interna de Integración (React / Inertia v3)

- [`resources/js/pages/company/integrations/storefront.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/integrations/storefront.tsx): administración de credenciales API por empresa, visualización única del secreto y guía rápida de endpoints REST.
- [`resources/js/components/app-sidebar.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/components/app-sidebar.tsx): enlace _API Tienda Virtual_.

### 3.4 Métricas de Verificación y Calidad

- **Suites de Pruebas Automatizadas (Pest):**
    - [`StorefrontApiIntegrationTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/StorefrontApiIntegrationTest.php)
    - [`EndToEndMultiRoleValidationTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/EndToEndMultiRoleValidationTest.php)
- **Calidad Estática y Compilación:** PHPStan Nivel 7 (0 errores), Laravel Pint limpio, TypeScript (`tsc --noEmit`, 0 errores), Vite Plus (`vp check` y `vp build` sin errores).

---

## 4. Tablero KANBAN (Estado Final — Terminados)

- [x] **TASK-701:** Migraciones central (`storefront_api_keys`) y tenant (`source_channel`/`external_reference`).
- [x] **TASK-702:** Middleware `AuthenticateStorefrontApiKey` (`TerminableMiddleware`) y registro de `routes/api.php`.
- [x] **TASK-703:** Servicios, controladores y vista interna `integrations/storefront.tsx` + `AppSidebar`.
- [x] **TASK-704:** `RoleTemplateSyncService` y comando `php artisan iam:sync-role-templates`.
- [x] **TASK-705:** `DatabaseBackupService` y comandos `db:backup-system` / `db:restore-tenant`.
- [x] **TASK-706:** Pruebas integrales `StorefrontApiIntegrationTest.php` y `EndToEndMultiRoleValidationTest.php`.
- [x] **TASK-707:** Auditoría final de calidad estática, compilación de producción y actualización de documentación en `docs/`.
