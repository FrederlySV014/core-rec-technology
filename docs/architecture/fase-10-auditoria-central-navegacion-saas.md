# Fase 10: Bitácora de Auditoría Central, Navegación Contextual y Consolidación del Core Administrativo (`/platform/audit` y Sidebar)

**Fecha de Implementación:** 1 de Noviembre de 2026  
**Módulos Involucrados:** `App\Modules\Audit`, `App\Modules\Access`, `App\Http\Middleware\HandleInertiaRequests`  
**Rutas Principales:** `/platform/audit`, `/dashboard`, `/app/{company:slug}/*`

---

## 1. Propósito Arquitectónico

Cerrar al 100% el Core Administrativo Central de **Rec Technology** unificando:

1. **Bitácora de Auditoría Central (`/platform/audit`):** Trazabilidad forense de eventos administrativos (`platform.*`), infraestructura PostgreSQL (`tenant.*`), seguridad empresarial (`company.*`) y autenticación (`auth.*`), con filtros reactivos e inspección detallada de diffs (`old_values` vs `new_values`).
2. **Contexto Compartido y Navegación Dinámica (`HandleInertiaRequests` y `AppSidebar`):** Resolución perezosa (_lazy closure_) de los permisos de plataforma (`auth.platform`) y del espacio comercial activo (`auth.currentCompany`) para presentar en la barra lateral únicamente las secciones autorizadas en cada contexto.

---

## 2. Componentes Backend Implementados

### 2.1. [`PlatformAuthorizationService::permissions()`](../../app/Modules/Access/Services/PlatformAuthorizationService.php)

- Resuelve en una sola consulta todos los slugs de permisos de ámbito `PermissionScope::Platform` asociados a los roles activos (`suspended_at IS NULL`) del operador autenticado.

### 2.2. [`HandleInertiaRequests`](../../app/Http/Middleware/HandleInertiaRequests.php)

Comparte de manera perezosa (`fn (): array => [...]`, evaluada únicamente al renderizar respuestas Inertia y después de ejecutar los middlewares de ruta como `ResolveCompanyContext`):

- `auth.platform`: `{ is_operator: bool, permissions: list<string> }`.
- `auth.currentCompany`: resumen del `CompanyContext` activo (`id`, `legal_name`, `trade_name`, `slug`, `is_owner`, `is_read_only`, `validity_status`, `enabled_modules`, `effective_permissions`) cuando el usuario opera bajo `/app/{company:slug}/*`, o `null` fuera de dicho prefijo.

### 2.3. [`PlatformStaffController::audit()`](../../app/Http/Controllers/Platform/PlatformStaffController.php)

- Carga las relaciones `user` y `company` de cada registro en `central_audit_logs`.
- Soporta filtrado combinado por:
    - `category`: `platform`, `tenant`, `company`, `auth` o `all`.
    - `company_id`: ID de empresa específica o `all`.
    - `search`: texto libre sobre acción, tipo/ID de entidad, IP, nombre/correo del actor o razón social/slug de empresa.
- Preserva compatibilidad JSON (`$request->wantsJson()`) devolviendo el paginador directo y entrega a Inertia las métricas globales (`stats`), lista de empresas (`companies`) y estado de filtros (`filters`).

---

## 3. Componentes Frontend Implementados

### 3.1. [`resources/js/pages/platform/audit/index.tsx`](../../resources/js/pages/platform/audit/index.tsx)

- Tarjetas KPI con conteo de eventos totales, eventos del Core Administrativo, eventos de infraestructura tenant y eventos de seguridad empresarial.
- Barra de búsqueda y selectores por categoría y empresa conectada mediante Wayfinder (`PlatformStaffController.audit`).
- Listado paginado con insignia semántica por categoría y modal de **Inspección Forense** que muestra actor, empresa, entidad afectada, dirección IP y comparativa JSON (`old_values` vs `new_values`).

### 3.2. [`resources/js/components/app-sidebar.tsx`](../../resources/js/components/app-sidebar.tsx) y [`resources/js/pages/dashboard.tsx`](../../resources/js/pages/dashboard.tsx)

- **Grupo General:** Selección de Empresa (`/dashboard`).
- **Grupo Core Administrativo** (según permisos específicos del operador):
    - Empresas y Bases (`/platform/companies` — `platform.companies.view`)
    - Licencias y Módulos (`/platform/licenses` — `platform.licenses.view`)
    - Personal del Core (`/platform/staff` — `platform.staff.view`)
    - Auditoría Central (`/platform/audit` — `platform.audit.view`)
- **Grupo Empresa Activa** (visible automáticamente al operar dentro de `/app/{company:slug}/*`):
    - Espacio Comercial (`/app/{slug}`)
    - Catálogo de Productos (`/app/{slug}/catalog` — requiere módulo `inventory` habilitado y permiso `inventory.products.view`)
    - Miembros y Accesos (`/app/{slug}/members` — requiere `commercial.members.view`)
    - Roles Empresariales (`/app/{slug}/roles` — requiere `commercial.roles.view`)

---

## 4. Verificación Consolidada del Core Administrativo (Fases 8, 9 y 10)

- **Suite Completa del Core Administrativo (Pest):**
    - `php artisan test --compact tests/Feature/Central/PlatformStaffManagementTest.php tests/Feature/Central/PlatformCompanyManagementTest.php tests/Feature/Central/PlatformLicenseManagementTest.php tests/Feature/Central/PlatformAuthorizationTest.php` $\rightarrow$ **30 pruebas aprobadas (164 aserciones, 0 fallos)**.
- **Calidad Backend y Frontend:**
    - `vendor/bin/pint --dirty --format agent` $\rightarrow$ **0 errores**.
    - `vendor/bin/phpstan analyse` (Nivel 7) $\rightarrow$ **0 errores**.
    - `pnpm run check:fix` y `pnpm run types:check` $\rightarrow$ **72 archivos verificados, 0 advertencias, 0 errores**.
    - `pnpm run build` $\rightarrow$ **Bundle de producción compilado exitosamente**.
