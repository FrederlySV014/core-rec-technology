# Sprint 7: Ciclo Completo de Ventas — Cotizaciones, Pedidos, Descuentos, Impuestos y Reglas de Stock

## 1. Objetivo del Sprint

Completar el flujo comercial de ventas en `app/Modules/Sales` incorporando cotizaciones de venta con conversión a pedido/venta, estados de ciclo de vida en pedidos, descuentos por línea y globales con cálculo tributario SUNAT exacto y reglas estrictas de afectación y reversión atómica de existencias en el Kardex.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID | Título | Estructura (Como / Quiero / Para) | Criterios de Aceptación | Dependencias |
| :--- | :--- | :--- | :--- | :--- |
| **HU40** | Emitir y convertir cotizaciones de venta | **Como** Vendedor Comercial<br/>**Quiero** crear cotizaciones de venta con vigencia y convertirlas a pedido o venta directa<br/>**Para** formalizar propuestas comerciales sin comprometer existencias antes de la aceptación del cliente. | 1. Genera correlativo `COTV-XXXXXX` sin afectar `product_stocks` ni `stock_movements`.<br/>2. Permite convertir la cotización a pedido en borrador o venta directa preservando ítems, precios y descuentos. | HU28, HU29 |
| **HU41** | Aplicar descuentos por línea y globales con cálculo tributario | **Como** Vendedor / Cajero<br/>**Quiero** aplicar descuentos porcentuales o montos fijos por producto y a nivel global<br/>**Para** otorgar condiciones comerciales manteniendo la exactitud del subtotal, IGV (18%) y total. | 1. Valida rangos de descuento (0–100% o ≤ importe bruto).<br/>2. Prorratea descuentos globales proporcionalmente sobre ítems gravados, exonerados e inafectos para que `subtotal + tax_amount == total_amount`. | HU30 |
| **HU42** | Controlar ciclo de vida de pedidos y reversión de stock al anular | **Como** Supervisor de Ventas / Almacén<br/>**Quiero** gestionar pedidos en borrador, confirmarlos, completarlos y anularlos con reversión automática de stock<br/>**Para** evitar rebajas duplicadas y garantizar la consistencia del Kardex ante anulaciones. | 1. Pedidos en `draft` no descuentan stock (`stock_deducted = false`).<br/>2. Confirmar o completar descuenta stock atómicamente una sola vez.<br/>3. Anular (`sales.orders.cancel`) revierte stock vía `ReturnIn` solo si `stock_deducted == true`. | HU32, HU34 |

---

## 2. Tablero KANBAN

- [x] **TASK-701:** Crear migración tenant `2026_11_21_000012_extend_sales_and_create_sales_quotes_tables.php` y actualizar `TenantProvisioningService`.
- [x] **TASK-702:** Crear enums `DiscountType`, `SalesQuoteStatus`, ampliar `SalesOrderStatus` y modelos `SalesQuote`/`SalesQuoteItem`/`SalesOrder`/`SalesOrderItem`.
- [x] **TASK-703:** Implementar `SalesCalculationService`, `SalesQuoteService` y ampliar `SalesOrderService` (`confirmOrder`, `completeOrder`, `cancelOrder`).
- [x] **TASK-704:** Actualizar `SalesOrderController`, FormRequests y rutas en `routes/web.php`.
- [x] **TASK-705:** Actualizar interfaz SPA `resources/js/pages/company/sales/index.tsx` con descuentos, modo pedido/cotización, pestaña de cotizaciones y acciones de ciclo de vida.
- [x] **TASK-706:** Redactar pruebas en `SalesCycleTest.php` y verificar calidad (PHPStan Nivel 7, Pint, TypeScript, Vite Plus).
