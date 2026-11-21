# Fase 8: Gestión Central de Empresas, Plantillas de Roles y Aprovisionamiento en UI (`/platform/companies`)

**Fecha de Implementación:** 31 de Octubre de 2026  
**Ámbito:** Core Administrativo Central (`central`)  
**Estado:** Implementado y Verificado

---

## 1. Objetivo de la Fase

Reemplazar los endpoints _stub_ de `/platform/companies` por un módulo de gobernanza central completo (Backend + Interfaz SPA en React 19 / Inertia v3) que permite a los operadores de **Rec Technology**:

1. **Registrar empresas clientes (`POST /platform/companies`)** con validación fiscal compuesta (`country_code + tax_id_type + tax_id`) y `slug` único.
2. **Materializar automáticamente las plantillas maestras de roles (`RoleTemplate` $\rightarrow$ `CompanyRole`)** al momento de crear cada empresa, marcando `company_owner` y `company_admin` como roles del sistema (`is_system = true`).
3. **Designar al titular inicial (`is_owner = true`)** de la organización durante el alta o posteriormente si la empresa fue registrada sin titular.
4. **Administrar el estado operativo (`PATCH /platform/companies/{company}/status`)**: Activar, Suspender (bloqueando de inmediato el acceso al espacio `/app/{company:slug}`) o Cancelar empresas.
5. **Operar el aprovisionamiento y mantenimiento técnico de PostgreSQL desde la interfaz web**:
    - Aprovisionamiento inicial (`POST /platform/companies/{company}/provision`).
    - Reintento / verificación con opción de recuperación forzada (`POST /platform/companies/{company}/provision/retry`).
    - Ejecución de migraciones comerciales incrementales (`POST /platform/companies/{company}/provision/migrate`).
    - Inspección visual del historial de etapas (`ProvisioningLog`).

---

## 2. Componentes Implementados y Modificados

### A. Backend (Conexión Central)

- **[`PlatformCompanyService`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Companies/Services/PlatformCompanyService.php):**
    - `createCompany(array $data, ?User $actor)`: Ejecuta en transacción sobre la base `central` el alta de la empresa, invoca `materializeDefaultRoles()` para clonar todas las plantillas de `role_templates` hacia `company_roles`, asigna opcionalmente la membresía titular (`is_owner = true`) con el rol `company_owner` y registra `platform.company.created` en [`CentralAuditLog`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Audit/Models/CentralAuditLog.php).
    - `updateCompany(Company $company, array $data, ?User $actor)`: Actualiza datos fiscales y de contacto, permite asignar titular inicial si la empresa aún carecía de uno y registra `platform.company.updated` con `old_values` y `new_values`.
    - `changeStatus(Company $company, CompanyStatus $status, ?User $actor)`: Conmuta el estado administrativo (`active`, `suspended`, `cancelled`, `pending`) y audita `platform.company.status_changed`.
- **Form Requests:**
    - [`StoreCompanyRequest`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Companies/Http/Requests/StoreCompanyRequest.php)
    - [`UpdateCompanyRequest`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Companies/Http/Requests/UpdateCompanyRequest.php)
    - [`UpdateCompanyStatusRequest`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Companies/Http/Requests/UpdateCompanyStatusRequest.php)
- **Controladores:**
    - [`PlatformCompanyController`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Http/Controllers/Platform/PlatformCompanyController.php): Soporta respuestas duales (JSON para pruebas/API e Inertia para el navegador), exponiendo métricas globales (`stats`), filtros (`search`, `administrative_status`, `provisioning_status`), resumen de licencia efectiva por empresa e historial reciente de aprovisionamiento.
    - [`PlatformProvisioningController`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Http/Controllers/Platform/PlatformProvisioningController.php) y [`TenantProvisioningService::migrateTenantDatabase()`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/TenantProvisioningService.php): Soporte para disparar migraciones comerciales desde el navegador con bloqueo exclusivo (`pg_try_advisory_lock`), validación de `tenant_identity` y reafirmación de privilegios mínimos DML (`grantErpPrivileges`).

### B. Frontend (React 19 + Inertia v3)

- **[`resources/js/pages/platform/companies/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/platform/companies/index.tsx):**
    - Tarjetas de indicadores KPI (Total empresas, Activas, Suspendidas, Bases Listas, Bases con Fallo).
    - Buscador reactivo y filtros por estado administrativo y estado técnico de base de datos.
    - Diálogos de Registro y Edición de empresa con autogeneración de `slug`.
    - Diálogo de **Infraestructura PostgreSQL** con metadatos de conexión (`rec_tenant_{id}`, rol DML `rec_app_{id}`), historial de ejecuciones (`ProvisioningLog`) y acciones de aprovisionamiento, reintento y migración incremental.

---

## 3. Verificación y Pruebas Automatizadas

- **Suite de Pruebas:** [`tests/Feature/Central/PlatformCompanyManagementTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Central/PlatformCompanyManagementTest.php) y [`tests/Feature/Central/PlatformAuthorizationTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Central/PlatformAuthorizationTest.php).
- **Resultados:** 13 pruebas aprobadas (60 aserciones, 0 fallos).
