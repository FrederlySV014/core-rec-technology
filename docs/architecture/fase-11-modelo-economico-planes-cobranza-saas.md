# Fase 11: Modelo Económico del Core Administrativo, Planes Tarifarios y Cobranza B2B (`/platform/billing`)

## 1. Propósito de la Fase

Incorporar el pilar financiero y comercial B2B dentro del **Core Administrativo Central**, permitiendo que el Superadmin y los Operadores Comerciales / Financieros gobiernen el catálogo de planes de suscripción, los precios e ingresos recurrentes de cada contrato de licencia, y el libro mayor de órdenes de cobro / facturas de suscripción emitidas a las empresas clientes.

---

## 2. Arquitectura de Base de Datos Central (`central`)

Migración: [`database/migrations/2026_11_01_000001_create_saas_billing_and_plans_tables.php`](../../database/migrations/2026_11_01_000001_create_saas_billing_and_plans_tables.php)

1. **`subscription_plans`**:
    - Catálogo maestro de planes comerciales (`code`, `name`, `description`, `billing_cycle` [`monthly`, `annual`, `one_time`, `custom`], `currency_code`, `price`, `default_max_users`, `default_max_branches`, `default_grace_days`, `is_active`).
2. **`subscription_plan_modules`**:
    - Tabla pivote que define qué módulos del Sistema de Gestión Comercial incluye por defecto cada plantilla de plan.
3. **Columnas económicas en `licenses`**:
    - `subscription_plan_id` (FK opcional hacia `subscription_plans`), `billing_cycle`, `currency_code`, `price`, `discount_amount`.
    - Métodos de dominio en [`License`](../../app/Modules/Licensing/Models/License.php): `netPrice()` y `mrrEquivalent()` (normaliza contratos mensuales y anuales divididos entre 12 para el cálculo exacto del MRR).
4. **`platform_invoices`**:
    - Libro mayor de órdenes de cobro / comprobantes B2B emitidos por la plataforma a las empresas clientes (`invoice_number` correlativo `REC-YYYY-NNNNN`, `company_id`, `license_id`, `concept`, `currency_code`, `subtotal`, `tax_amount`, `total_amount`, `issue_date`, `due_date`, `paid_at`, `status` [`pending`, `paid`, `overdue`, `void`], `payment_method`, `payment_reference`, `issued_by_user_id`, `notes`).

---

## 3. Componentes Backend Implementados

- **Enums:**
    - [`BillingCycle`](../../app/Modules/Licensing/Enums/BillingCycle.php): `Monthly`, `Annual`, `OneTime`, `Custom`.
    - [`InvoiceStatus`](../../app/Modules/Licensing/Enums/InvoiceStatus.php): `Draft`, `Pending`, `Paid`, `Overdue`, `Void`.
- **Modelos Eloquent Centrales:**
    - [`SubscriptionPlan`](../../app/Modules/Licensing/Models/SubscriptionPlan.php) y [`PlatformInvoice`](../../app/Modules/Licensing/Models/PlatformInvoice.php).
- **Servicios de Dominio:**
    - [`PlatformBillingService`](../../app/Modules/Licensing/Services/PlatformBillingService.php):
        - `savePlan()`: Creación y actualización de planes comerciales con validación automática del grafo de dependencias de módulos (`ModuleDependencyValidator`).
        - `issueInvoice()`: Emisión manual o automática de órdenes de cobro B2B con numeración correlativa y cálculo de vencimiento.
        - `recordPayment()`: Registro de recaudación con método de pago (`Transferencia Bancaria`, `Yape/Plin Corporativo`, `Tarjeta`, etc.) y referencia de operación.
        - `voidInvoice()`: Anulación controlada de órdenes de cobro pendientes/vencidas con restricción sobre facturas ya pagadas.
        - `calculateFinancialSummary()`: Motor de métricas financieras en tiempo real (`MRR`, `ARR`, `ARPU`, recaudación histórica y últimos 30 días, cuentas por cobrar vigentes y cartera morosa vencida).
    - [`PlatformLicenseService`](../../app/Modules/Licensing/Services/PlatformLicenseService.php):
        - Integrado con `PlatformBillingService` para que al emitir o renovar una licencia se almacenen sus condiciones económicas y, opcionalmente (`generate_invoice = true`), se emita la orden de cobro B2B en la misma transacción.
- **Controladores y Rutas:**
    - [`PlatformBillingController`](../../app/Http/Controllers/Platform/PlatformBillingController.php):
        - `GET /platform/billing` (`platform.billing.index`)
        - `POST /platform/billing/plans` (`platform.billing.plans.store`)
        - `PUT /platform/billing/plans/{plan}` (`platform.billing.plans.update`)
        - `POST /platform/billing/invoices` (`platform.billing.invoices.store`)
        - `PATCH /platform/billing/invoices/{invoice}/pay` (`platform.billing.invoices.pay`)
        - `PATCH /platform/billing/invoices/{invoice}/void` (`platform.billing.invoices.void`)

---

## 4. Interfaz SPA (`Inertia v3 + React 19`)

- **Pantalla Principal [`resources/js/pages/platform/billing/index.tsx`](../../resources/js/pages/platform/billing/index.tsx):**
    - **Tarjetas Ejecutivas de Finanzas del Core Administrativo:** `Ingreso Mensual Recurrente`, `Proyección Anual` + `Promedio/Emp`, `Recaudación últimos 30 días` + histórico cobrado, y `Cuentas por Cobrar / Cartera Vencida (Morosidad)`.
    - **Pestaña "Libro de Cobranza y Facturas B2B":** Buscador y filtro por estado (`paid`, `pending`, `overdue`, `void`) y empresa, modal de emisión de orden de cobro con cálculo automático de IGV (18%), modal de registro de pago y acción de anulación.
    - **Pestaña "Catálogo de Planes Comerciales":** Tarjetas con precio, ciclo, cupos y módulos preconfigurados, más modal de creación/edición de plantillas de planes.
- **Integración en [`resources/js/pages/platform/licenses/index.tsx`](../../resources/js/pages/platform/licenses/index.tsx):**
    - Selector de plantilla de plan comercial que autocompleta precio, ciclo, cupos, días de gracia y módulos al emitir o renovar un contrato, junto con visualización de precio neto y mensualidad equivalente en cada tarjeta de licencia.
- **Navegación Contextual [`resources/js/components/app-sidebar.tsx`](../../resources/js/components/app-sidebar.tsx):**
    - Nuevo ítem **"Finanzas y Planes"** (`/platform/billing`) visible para operadores con permiso `platform.billing.view`.

---

## 5. Verificación Automatizada

- Suite de pruebas [`tests/Feature/Central/PlatformBillingManagementTest.php`](../../tests/Feature/Central/PlatformBillingManagementTest.php):
    - Control de acceso granular (`platform.billing.view` vs `platform.billing.manage`).
    - Creación y actualización de planes con validación de dependencias de módulos.
    - Emisión de licencia vinculada a plan con generación automática de factura B2B y cálculo de `MRR` / `ARR`.
    - Registro de pago, bloqueo de anulación de facturas pagadas, anulación de órdenes pendientes y trazabilidad en `central_audit_logs`.
