# Fase 9: Gestión Central de Licencias, Renovaciones y Catálogo de Módulos (`/platform/licenses`)

**Fecha de Implementación:** 31 de Octubre de 2026  
**Módulos Involucrados:** `App\Modules\Licensing`, `App\Modules\Audit`  
**Rutas Principales:** `/platform/licenses`, `/platform/licenses/renew`, `/platform/modules/{module}/status`

---

## 1. Propósito Arquitectónico

Completar el gobierno comercial del Core Administrativo permitiendo que los operadores administren desde el navegador (`/platform/licenses`) el ciclo de vida completo de los contratos empresariales:

1. **Emisión, Edición y Suspensión de Licencias (`License`):** Control de intervalos temporales semiabiertos $[starts\_at, effective\_ends\_at)$, cupos de asientos (`max_users`) y sucursales (`max_branches`).
2. **Renovación sin Solapamiento (`renewLicense`):** Ajuste automático del periodo de gracia de una licencia previa cuando el nuevo contrato inicia durante su ventana de gracia, respetando la restricción de exclusión GiST `licenses_no_overlap_excl` en PostgreSQL.
3. **Gobierno del Catálogo Maestro de Módulos (`Module`):** Validación estricta del grafo de dependencias (`module_dependencies`), inclusión obligatoria de módulos núcleo (`is_core = true`) y protección contra desactivación de módulos con dependientes activos.

---

## 2. Componentes Backend Implementados

### 2.1. Modelo [`License`](../../app/Modules/Licensing/Models/License.php) y [`LicenseResolverService`](../../app/Modules/Licensing/Services/LicenseResolverService.php)

- **Recálculo automático de `effective_ends_at`:** En `License::booted()`, cuando `expires_at` o `grace_period_days` cambian (`isDirty(['expires_at', 'grace_period_days'])`) y `effective_ends_at` no fue fijado manualmente en la misma operación, se recalcula `effective_ends_at = expires_at->addDays($grace_period_days)` (o `null` para licencias perpetuas).
- **`validateModuleDependencies(array $moduleIds)`:**
    - Garantiza que todos los módulos activos con `is_core = true` (`core_commercial`) queden incluidos automáticamente.
    - Verifica que ningún módulo seleccionado esté inactivo en el catálogo central.
    - Comprueba que todas las dependencias declaradas en `module_dependencies` estén presentes (ej. `sunat_billing` exige `sales`, que a su vez exige `inventory` y `core_commercial`).
- **`resolveLicenseValidityAt(License $license)`:** Determina el estado temporal individual (`active`, `grace_period`, `future`, `expired`, `none`) de cada contrato en el historial.

### 2.2. [`PlatformLicenseService`](../../app/Modules/Licensing/Services/PlatformLicenseService.php)

Servicio transaccional sobre la conexión `'central'` con bloqueo pesimista por empresa (`lockForUpdate()`):

- `issueLicense(Company $company, array $data, ?User $actor)`: Valida no-solapamiento con `validateNoOverlap`, valida dependencias de módulos, genera `license_key` único (`REC-{SLUG}-{YEAR}-{RAND}`), sincroniza `license_modules` y audita `platform.license.issued`.
- `renewLicense(Company $company, array $data, ?User $actor)`: Trunca limpiamente el periodo de gracia activo anterior mediante `adjustPreviousGracePeriodForRenewal`, valida no-solapamiento, hereda o actualiza módulos y audita `platform.license.renewed`.
- `updateLicense(License $license, array $data, ?User $actor)`: Actualiza parámetros contractuales y módulos habilitados (`modules()->sync()`), recalculando `effective_ends_at` y auditando `platform.license.updated`.
- `changeStatus(License $license, LicenseAdministrativeStatus $status, ?User $actor)`: Suspende, reactiva (validando no-solapamiento previo) o cancela una licencia y audita `platform.license.status_changed`.
- `updateModuleStatus(Module $module, string $status, ?User $actor)`: Impide desactivar módulos `is_core` o módulos requeridos por otros módulos activos y audita `platform.module.status_changed`.

### 2.3. [`PlatformLicenseController`](../../app/Http/Controllers/Platform/PlatformLicenseController.php) y Form Requests

- `GET /platform/licenses` (`platform.licenses.index` — `platform.can:platform.licenses.view`)
- `POST /platform/licenses` (`platform.licenses.store` — `platform.can:platform.licenses.manage`)
- `POST /platform/licenses/renew` (`platform.licenses.renew` — `platform.can:platform.licenses.manage`)
- `PUT /platform/licenses/{license}` (`platform.licenses.update` — `platform.can:platform.licenses.manage`)
- `PATCH /platform/licenses/{license}/status` (`platform.licenses.status` — `platform.can:platform.licenses.manage`)
- `PATCH /platform/modules/{module}/status` (`platform.modules.status` — `platform.can:platform.modules.manage`)

---

## 3. Interfaz SPA (`/platform/licenses`)

Construida en [`resources/js/pages/platform/licenses/index.tsx`](../../resources/js/pages/platform/licenses/index.tsx) e integrada con Laravel Wayfinder:

- **Tarjetas KPI:** Total de contratos, licencias activas hoy, licencias en periodo de gracia (modo solo lectura) y módulos activos en catálogo.
- **Pestaña 1 — Contratos y Licencias:**
    - Búsqueda por clave, plan, razón social o RUC, y filtros por empresa y estado de vigencia.
    - Barra visual de ocupación de asientos (`miembros activos + invitaciones pendientes / max_users`), fechas de inicio/vencimiento/gracia y badges de módulos contratados.
    - Modales de **Emisión**, **Renovación** y **Edición** con selector interactivo de módulos que resuelve dependencias en cascada automáticamente.
- **Pestaña 2 — Catálogo Maestro de Módulos del Sistema:**
    - Tarjetas de los 7 módulos del sistema mostrando dependencias, módulos dependientes, permisos comerciales gobernados y control de activación/desactivación global.

---

## 4. Verificación Ejecutada

- **Pruebas Automatizadas (Pest):**
    - `php artisan test --compact tests/Feature/Central/PlatformLicenseManagementTest.php tests/Feature/Central/LicensingResolutionTest.php` $\rightarrow$ **14 pruebas aprobadas (74 aserciones, 0 fallos)**.
- **Calidad y Tipado:**
    - `vendor/bin/pint --dirty --format agent` $\rightarrow$ **0 errores**.
    - `vendor/bin/phpstan analyse app/Http/Controllers/Platform/ app/Modules/Licensing/ app/Modules/Companies/ --memory-limit=512M` $\rightarrow$ **Nivel 7 aprobado con 0 errores**.
    - `pnpm run check:fix` y `pnpm run types:check` $\rightarrow$ **71 archivos verificados, 0 advertencias, 0 errores**.
