# Fase 12: Panel de Control del Core Administrativo en `/dashboard` y Navegación Contextual

## 1. Propósito de la Fase

Transformar la ruta central `/dashboard` en un **Centro de Mando del Core Administrativo** adaptativo cuando el usuario autenticado es un Operador del Core (`canAccessPlatform = true`), eliminando la pantalla vacía _"Sin empresas disponibles"_ para perfiles como el Superadmin, Operadores Comerciales, Soporte o Seguridad, y preservando la selección de empresas comerciales para usuarios estándar e híbridos.

---

## 2. Arquitectura Backend (`PlatformDashboardController`)

Archivo: [`app/Http/Controllers/Platform/PlatformDashboardController.php`](../../app/Http/Controllers/Platform/PlatformDashboardController.php)

- **Aislamiento Estricto en Base Central (`central`):**
    - Todas las métricas ejecutivas se consolidan exclusivamente contra la conexión `central`, garantizando 0 conexiones abiertas hacia bases de datos de tenants comerciales durante la carga de `/dashboard`.
- **Estructura del Payload `saasOverview`:**
    1. **`financial`** (delegado a `PlatformBillingService::calculateFinancialSummary()`):
        - `mrr`, `arr`, `arpu`, `active_paying_companies`, `collected_total`, `collected_last_30_days`, `pending_receivables`, `overdue_receivables`, `overdue_invoices_count`, `revenue_by_plan`.
    2. **`operational`:**
        - Empresas registradas (`companies_total`, `companies_active`, `companies_suspended`, `companies_pending`).
        - Estado de contratos (`licenses_active`, `licenses_grace_period`, `licenses_expiring_30d`, `licenses_expired_or_none`).
        - Estado del clúster PostgreSQL (`tenants_ready`, `tenants_pending`, `tenants_failed`).
        - Comunidad IAM (`platform_staff_active`, `commercial_members_active`).
    3. **`module_adoption`:**
        - Cálculo de penetración comercial (`active_companies_count` y `adoption_percent`) por cada módulo activo del catálogo maestro del Sistema de Gestión Comercial (`core_commercial`, `inventory`, `sales`, `purchases`, `sunat_billing`, `storefront_api`, `reports`).
    4. **`action_alerts` (Centro de Acción Inmediata y Retención Proactiva):**
        - Detecta automáticamente y genera accesos directos de resolución para:
            - Contratos en **Periodo de Gracia (Solo Lectura)** (`grace_period`).
            - Contratos **Próximos a Vencer en ≤ 30 días** (`expiring_soon`).
            - Empresas activas con **Base PostgreSQL sin aprovisionar** (`tenant_unprovisioned`) o **con fallo** (`tenant_failed`).
            - **Facturas B2B Vencidas (`invoice_overdue`)**.
    5. **`recent_activity`:**
        - Últimos 8 eventos registrados en `central_audit_logs` con actor, empresa objetivo, código de acción y marca temporal.

---

## 3. Interfaz SPA Adaptativa y Menú Contextual

1. **Vista Adaptativa [`resources/js/pages/dashboard.tsx`](../../resources/js/pages/dashboard.tsx):**
    - **Operador Puro del Core (`canAccessPlatform && memberships.length === 0`):** Renderiza directamente el **Centro de Mando — Core Administrativo** sin mostrar la tarjeta vacía _"Sin empresas disponibles"_.
    - **Usuario Híbrido (`canAccessPlatform && memberships.length > 0`):** Muestra un conmutador superior por pestañas entre **"Core Administrativo"** y **"Mis Empresas Comerciales ({n})"**.
    - **Usuario Comercial Estándar (`!canAccessPlatform`):** Muestra directamente sus tarjetas de acceso a empresas comerciales autorizadas.
2. **Menú Lateral [`resources/js/components/app-sidebar.tsx`](../../resources/js/components/app-sidebar.tsx):**
    - Renombra contextualmente el ítem principal de `"Selección de Empresa"` a **`"Panel de Control Core"`** cuando `auth.platform.is_operator` es verdadero, y el grupo de navegación a **`"Core Administrativo"`**.

---

## 4. Verificación Automatizada

- Suite [`tests/Feature/Central/PlatformDashboardTest.php`](../../tests/Feature/Central/PlatformDashboardTest.php) + [`tests/Feature/Central/CentralAuthTest.php`](../../tests/Feature/Central/CentralAuthTest.php):
    - Verifica que el operador del Core Administrativo recibe `saasOverview` completo con cálculo exacto de ingresos recurrentes, alertas proactivas (`expiring_soon`, `tenant_unprovisioned`, `invoice_overdue`) y que la conexión por defecto permanece en `central`.
    - Verifica que un usuario comercial sin rol de plataforma recibe `saasOverview = null` y únicamente sus membresías autorizadas.
