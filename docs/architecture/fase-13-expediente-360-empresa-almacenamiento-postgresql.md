# Fase 13: Vista 360° de Empresa Cliente, Resumen Económico y Métrica de Almacenamiento PostgreSQL (`/platform/companies`)

## 1. Propósito de la Fase

Consolidar la vista operativa y financiera de cada empresa cliente dentro de `/platform/companies`, integrando el **Total Histórico Cobrado**, su mensualidad activa de suscripción, el saldo por cobrar y morosidad vencida, el tamaño físico en disco de su base de datos aislada en PostgreSQL (`pg_database_size`) y un modal interactivo de **Expediente 360° de Empresa Cliente**.

---

## 2. Enriquecimiento Backend (`PlatformCompanyController`)

Archivo: [`app/Http/Controllers/Platform/PlatformCompanyController.php`](../../app/Http/Controllers/Platform/PlatformCompanyController.php)

1. **Resumen Económico B2B por Empresa (`billing`):**
    - `mrr`: ingreso mensual equivalente de la licencia efectiva vigente o en gracia.
    - `ltv_paid`: suma histórica de facturas B2B pagadas (`InvoiceStatus::Paid`).
    - `pending_balance`: suma de facturas pendientes y vencidas por cobrar.
    - `overdue_balance`: suma de facturas vencidas en mora (`isOverdue()`).
    - `invoices_count`: total de comprobantes emitidos no anulados.
    - `recent_invoices`: últimos 5 comprobantes B2B emitidos a la empresa.
2. **Métrica Física de Almacenamiento PostgreSQL (`resolveDatabaseSizes`):**
    - Consulta en lote sobre el catálogo del sistema PostgreSQL (`pg_database`):
        ```sql
        SELECT datname,
               pg_database_size(datname) AS size_bytes,
               pg_size_pretty(pg_database_size(datname)) AS size_pretty
        FROM pg_database
        WHERE datname IN (...)
        ```
    - Expone `database_size_bytes` y `database_size_pretty` dentro del bloque `provisioning` de cada empresa, permitiendo al operador del Core Administrativo supervisar el consumo real de disco por empresa sin abrir conexiones individuales a cada base comercial.

---

## 3. Interfaz SPA (`resources/js/pages/platform/companies/index.tsx`)

Archivo: [`resources/js/pages/platform/companies/index.tsx`](../../resources/js/pages/platform/companies/index.tsx)

1. **Tarjetas de Empresa Enriquecidas:**
    - Insignias de `Mensualidad`, alerta de `Mora` (si presenta saldo vencido) y badge de almacenamiento físico PostgreSQL (`HardDrive` + `database_size_pretty`, ej. `8.4 MB`).
    - Cuarta columna de resumen **"Salud Económica (B2B)"** con `Total Cobrado` y `Por cobrar`.
2. **Modal Interactivo "Expediente 360° de Empresa Cliente":**
    - **Sección 1 — Resumen Económico e Historial de Cobranza B2B:** Tarjetas de `Mensualidad Activa`, `Total Histórico Cobrado`, `Saldo por Cobrar`, `Deuda Vencida (Mora)`, listado de los últimos 5 documentos de cobro y enlace directo a `/platform/billing?company={slug}`.
    - **Sección 2 — Contrato de Licencia, Asientos y Módulos Comerciales:** Plan vigente, clave de licencia, proporción de asientos ocupados y badges de módulos habilitados con enlace directo a `/platform/licenses?company={slug}`.
    - **Sección 3 — Aislamiento PostgreSQL y Almacenamiento Físico:** Nombre de la base física `rec_tenant_{id}`, tamaño en disco reportado por `pg_database_size` y rol DML de mínimo privilegio `rec_app_{id}`.

---

## 4. Verificación Automatizada

- Suite [`tests/Feature/Central/PlatformCompanyManagementTest.php`](../../tests/Feature/Central/PlatformCompanyManagementTest.php):
    - Verifica que tras aprovisionar una base tenant real, emitir una licencia activa y registrar facturas pagadas y vencidas, el endpoint `/platform/companies` devuelve `billing.mrr`, `billing.ltv_paid`, `billing.pending_balance`, `billing.overdue_balance`, `provisioning.database_size_bytes > 0` y `provisioning.database_size_pretty` poblado.
