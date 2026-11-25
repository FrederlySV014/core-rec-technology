# Sprint 5: Gestión Comercial Avanzada — Inventario, Compras y Ciclo Completo de Ventas

## 1. Objetivo del Sprint

Consolidar el núcleo operativo avanzado del Sistema de Gestión Comercial Multiempresa (Fases 20, 21 y 22) dentro de cada base de datos comercial aislada (`rec_tenant_{company_id}`), integrando tres pilares críticos de la operación diaria:
1. **Inventario Avanzado (Fase 20):** devoluciones tipificadas de clientes y a proveedores, transferencias entre almacenes vía HTTP, sesiones de conteo físico (`CF-XXXXXX`) con conciliación automática al Kardex, alertas configurables de stock (agotado, bajo y sobrestock) y auditoría matemática de consistencia de movimientos.
2. **Compras y Proveedores (Fase 21):** directorio de proveedores, cotizaciones (`COTC-XXXXXX`), órdenes de compra (`OC-XXXXXX`) y recepciones parciales o totales (`REC-XXXXXX`), garantizando que **únicamente las cantidades efectivamente recibidas generen ingresos al inventario y al Kardex**.
3. **Ciclo Completo de Ventas (Fase 22):** cotizaciones de venta (`COTV-XXXXXX`) con conversión a pedido o venta directa, descuentos por línea y globales con prorrateo tributario SUNAT (18% IGV), ciclo de vida de pedidos (`draft → confirmed → completed / cancelled`) y reglas estrictas de descuento único y reversión atómica de stock al anular.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID | Título | Estructura (Como / Quiero / Para) | Criterios de Aceptación | Dependencias (ID de historias de las que depende) |
| :--- | :--- | :--- | :--- | :--- |
| **HU34** | Registrar devoluciones y transferencias de inventario | **Como** Jefe de Almacén<br/>**Quiero** registrar devoluciones de clientes, devoluciones a proveedores y transferencias entre sedes desde el sistema<br/>**Para** reflejar con trazabilidad exacta el ingreso o salida real de mercadería. | 1. Soporta `return_in` (reingreso de cliente) y `return_out` (salida a proveedor) impidiendo saldos negativos.<br/>2. Registra `reference_type` (`customer_return` / `supplier_return`) en `stock_movements`.<br/>3. Permite transferir stock entre dos almacenes activos en una sola transacción atómica vía `POST /inventory/transfer`. | HU27 |
| **HU35** | Ejecutar conteos físicos con conciliación al Kardex | **Como** Jefe de Almacén<br/>**Quiero** abrir sesiones de conteo físico por almacén, ingresar las existencias reales y cerrar el conteo conciliando diferencias<br/>**Para** alinear el stock del sistema con el inventario físico real de forma auditable. | 1. Genera correlativo secuencial `CF-XXXXXX` capturando el stock teórico de productos físicos activos.<br/>2. Impide cerrar el conteo si algún ítem no tiene cantidad contada.<br/>3. Al completar, recalcula diferencias contra el stock en vivo y genera movimientos `count_in` o `count_out` solo donde existan variaciones.<br/>4. Permite anular conteos en progreso sin alterar existencias. | HU27 |
| **HU36** | Configurar alertas de stock y auditar consistencia del Kardex | **Como** Administrador / Auditor de Inventario<br/>**Quiero** configurar umbrales mínimos/máximos, filtrar el Kardex y comprobar la consistencia matemática entre movimientos y saldos<br/>**Para** anticipar quiebres de stock y garantizar que el Kardex no presente descuadres. | 1. Permite definir `min_quantity` y `max_quantity` por producto/almacén clasificando alertas en `out_of_stock`, `low_stock` y `over_stock`.<br/>2. El Kardex permite filtrar por almacén, tipo de movimiento y fechas.<br/>3. El endpoint `GET /inventory/consistency` valida la cadena cronológica de `stock_movements` y su cuadre exacto contra `product_stocks`, detectando cualquier alteración fuera de banda. | HU27, HU34, HU35 |
| **HU37** | Gestionar directorio de proveedores | **Como** Responsable de Compras<br/>**Quiero** registrar y mantener proveedores con RUC/DNI, contacto y plazo de crédito<br/>**Para** emitir cotizaciones y órdenes de compra con datos comerciales consistentes. | 1. Índice parcial único `(document_type, document_number)` aislado por empresa.<br/>2. Registra razón social, nombre comercial, contacto, correo, teléfono, dirección y días de crédito.<br/>3. Impide eliminar proveedores con cotizaciones u órdenes asociadas (solo desactivación). | HU27 |
| **HU38** | Registrar cotizaciones y órdenes de compra | **Como** Responsable de Compras<br/>**Quiero** crear cotizaciones de compra, convertirlas a órdenes de compra y aprobarlas<br/>**Para** planificar y autorizar el abastecimiento sin alterar prematuramente las existencias. | 1. Genera correlativos secuenciales `COTC-XXXXXX` y `OC-XXXXXX` con cálculo de subtotal e IGV.<br/>2. Ninguna cotización u orden de compra (en borrador o aprobada) genera movimientos en `product_stocks` ni `stock_movements`.<br/>3. Impide anular órdenes que ya registren mercadería recibida. | HU37 |
| **HU39** | Registrar recepciones de mercadería con ingreso al Kardex | **Como** Almacenero / Responsable de Compras<br/>**Quiero** recibir parcial o totalmente los productos de una orden de compra aprobada<br/>**Para** que únicamente las cantidades recibidas ingresen al almacén y actualicen el Kardex y costo de referencia. | 1. Solo permite recibir sobre órdenes en estado `approved` o `partially_received`.<br/>2. Rechaza cantidades que superen el saldo pendiente por ítem (HTTP 422).<br/>3. Registra `REC-XXXXXX`, actualiza el estado de la OC (`partially_received` / `received`) e invoca `InventoryStockService` con `StockMovementType::Purchase`. | HU27, HU38 |
| **HU40** | Emitir y convertir cotizaciones de venta | **Como** Vendedor Comercial<br/>**Quiero** crear cotizaciones de venta con vigencia y convertirlas a pedido o venta directa<br/>**Para** formalizar propuestas comerciales sin comprometer existencias antes de la aceptación del cliente. | 1. Genera correlativo `COTV-XXXXXX` sin afectar `product_stocks` ni `stock_movements`.<br/>2. Permite convertir la cotización a pedido en borrador o venta directa preservando ítems, precios y descuentos.<br/>3. Controla estados de vigencia y conversión para evitar duplicidades. | HU28, HU29 |
| **HU41** | Aplicar descuentos por línea y globales con cálculo tributario | **Como** Vendedor / Cajero<br/>**Quiero** aplicar descuentos porcentuales o montos fijos por producto y a nivel global<br/>**Para** otorgar condiciones comerciales manteniendo la exactitud del subtotal, IGV (18%) y total. | 1. Valida rangos de descuento (0–100% o ≤ importe bruto).<br/>2. Prorratea descuentos globales proporcionalmente sobre ítems gravados, exonerados e inafectos para que `subtotal + tax_amount == total_amount`.<br/>3. Registra el detalle completo de descuentos en `sales_orders`, `sales_order_items`, `sales_quotes` y `sales_quote_items`. | HU30 |
| **HU42** | Controlar ciclo de vida de pedidos y reversión de stock al anular | **Como** Supervisor de Ventas / Almacén<br/>**Quiero** gestionar pedidos en borrador, confirmarlos, completarlos y anularlos con reversión automática de stock<br/>**Para** evitar rebajas duplicadas y garantizar la consistencia del Kardex ante anulaciones. | 1. Pedidos en `draft` no descuentan stock (`stock_deducted = false`).<br/>2. Confirmar o completar descuenta stock atómicamente una sola vez.<br/>3. Anular (`sales.orders.cancel`) revierte stock vía `ReturnIn` solo si `stock_deducted == true`. | HU32, HU34 |

---

## 2. Tablero KANBAN (Estado Inicial — Pendientes)

- [ ] **TASK-501:** Crear migración tenant `2026_11_21_000010_create_inventory_counts_tables.php` y otorgar privilegios DML en `TenantProvisioningService`.
- [ ] **TASK-502:** Ampliar `StockMovementType` (`return_in`, `return_out`, `count_in`, `count_out`), crear `InventoryCountStatus`, modelos `InventoryCount`/`InventoryCountItem` y métodos de alerta (`isOverStock`, `alertLevel`) en `ProductStock`.
- [ ] **TASK-503:** Ampliar `InventoryStockService` con `recordReturn()` y `verifyConsistency()`, implementar `InventoryCountService`, controladores y actualizar `resources/js/pages/company/inventory/index.tsx`.
- [ ] **TASK-504:** Crear migración tenant `2026_11_21_000011_create_purchases_tables.php` y registrar privilegios DML en `TenantProvisioningService`.
- [ ] **TASK-505:** Implementar enums (`PurchaseQuoteStatus`, `PurchaseOrderStatus`), modelos Eloquent y servicios `PurchaseQuoteService`, `PurchaseOrderService` y `PurchaseReceiptService` en `app/Modules/Purchases`.
- [ ] **TASK-506:** Implementar `SupplierController`, `PurchaseController`, FormRequests, rutas y vista React `resources/js/pages/company/purchases/index.tsx` con enlace en `AppSidebar`.
- [ ] **TASK-507:** Crear migración tenant `2026_11_21_000012_extend_sales_and_create_sales_quotes_tables.php` y actualizar `TenantProvisioningService`.
- [ ] **TASK-508:** Crear enums `DiscountType` y `SalesQuoteStatus`, ampliar `SalesOrderStatus`, implementar `SalesCalculationService` y `SalesQuoteService`, y extender `SalesOrderService` (`confirmOrder`, `completeOrder`, `cancelOrder`).
- [ ] **TASK-509:** Actualizar `SalesOrderController`, rutas y vista SPA `resources/js/pages/company/sales/index.tsx` con descuentos, cotizaciones y ciclo de vida de pedidos.
- [ ] **TASK-510:** Redactar pruebas automatizadas en `InventoryAdvancedTest.php`, `PurchasesWorkflowTest.php` y `SalesCycleTest.php`, y verificar calidad con PHPStan Nivel 7, Pint, TypeScript, Biome y Vite Plus.

---

## 3. Incremento del Sprint (Entregables de Software)

### 3.1 Capa de Base de Datos Comercial (PostgreSQL Tenant)
- [`2026_11_21_000010_create_inventory_counts_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000010_create_inventory_counts_tables.php): tablas `inventory_counts`, `inventory_count_items` y columna `max_quantity` en `product_stocks`.
- [`2026_11_21_000011_create_purchases_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000011_create_purchases_tables.php): tablas `suppliers`, `purchase_quotes`, `purchase_quote_items`, `purchase_orders`, `purchase_order_items`, `purchase_receipts` y `purchase_receipt_items`.
- [`2026_11_21_000012_extend_sales_and_create_sales_quotes_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000012_extend_sales_and_create_sales_quotes_tables.php): tablas `sales_quotes`, `sales_quote_items` y columnas de descuentos, ciclo de vida y `stock_deducted` en `sales_orders` / `sales_order_items`.
- Actualización de `$erpTables` en [`TenantProvisioningService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/TenantProvisioningService.php) asegurando privilegios DML mínimos para `rec_app_{id}`.

### 3.2 Lógica de Negocio y Servicios de Dominio
- **Inventario (`app/Modules/Inventory`):** [`InventoryStockService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Services/InventoryStockService.php), [`InventoryCountService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Services/InventoryCountService.php), [`InventoryCountController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Http/Controllers/InventoryCountController.php) y [`InventoryStockController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Http/Controllers/InventoryStockController.php).
- **Compras (`app/Modules/Purchases`):** [`PurchaseQuoteService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Purchases/Services/PurchaseQuoteService.php), [`PurchaseOrderService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Purchases/Services/PurchaseOrderService.php), [`PurchaseReceiptService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Purchases/Services/PurchaseReceiptService.php), [`SupplierController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Purchases/Http/Controllers/SupplierController.php) y [`PurchaseController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Purchases/Http/Controllers/PurchaseController.php).
- **Ventas (`app/Modules/Sales`):** [`SalesCalculationService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Services/SalesCalculationService.php), [`SalesQuoteService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Services/SalesQuoteService.php), [`SalesOrderService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Services/SalesOrderService.php) y [`SalesOrderController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Http/Controllers/SalesOrderController.php).

### 3.3 Vistas de Usuario en React / Inertia v3
- [`resources/js/pages/company/inventory/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/inventory/index.tsx): ajustes, devoluciones, transferencias, alertas mín/máx, conteos físicos `CF-`, filtros de Kardex y verificación de consistencia.
- [`resources/js/pages/company/purchases/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/purchases/index.tsx): gestión integral con 4 pestañas (Órdenes de Compra, Cotizaciones, Recepciones y Proveedores).
- [`resources/js/pages/company/sales/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/sales/index.tsx): descuentos por línea/globales, modo cotización/pedido/venta directa, pestaña de cotizaciones y acciones de confirmación/completado/anulación.
- [`resources/js/components/app-sidebar.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/components/app-sidebar.tsx): enlace contextual a *Compras y Proveedores*.

### 3.4 Métricas de Verificación y Calidad
- **Suites de Pruebas Automatizadas (Pest):**
  - [`InventoryAdvancedTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/InventoryAdvancedTest.php)
  - [`PurchasesWorkflowTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/PurchasesWorkflowTest.php)
  - [`SalesCycleTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/SalesCycleTest.php)
- **Calidad Estática y Compilación:** PHPStan Nivel 7 (0 errores), Laravel Pint limpio, TypeScript (`tsc --noEmit`, 0 errores), Vite Plus (`vp check` y `vp build` sin errores).

---

## 4. Tablero KANBAN (Estado Final — Terminados)

- [x] **TASK-501:** Migración tenant `2026_11_21_000010_create_inventory_counts_tables.php` y privilegios DML en `TenantProvisioningService`.
- [x] **TASK-502:** Enums, modelos `InventoryCount`/`InventoryCountItem` y alertas multinivel en `ProductStock`.
- [x] **TASK-503:** `InventoryStockService`, `InventoryCountService`, controladores y vista `inventory/index.tsx`.
- [x] **TASK-504:** Migración tenant `2026_11_21_000011_create_purchases_tables.php` y privilegios DML.
- [x] **TASK-505:** Módulo `app/Modules/Purchases` con servicios de cotizaciones, órdenes y recepciones.
- [x] **TASK-506:** Controladores de compras/proveedores y vista SPA `purchases/index.tsx` + `AppSidebar`.
- [x] **TASK-507:** Migración tenant `2026_11_21_000012_extend_sales_and_create_sales_quotes_tables.php` y privilegios DML.
- [x] **TASK-508:** `SalesCalculationService`, `SalesQuoteService` y ciclo de vida en `SalesOrderService`.
- [x] **TASK-509:** Actualización de `SalesOrderController`, rutas y vista `sales/index.tsx`.
- [x] **TASK-510:** Pruebas automatizadas y verificación integral (PHPStan Nivel 7, Pint, TypeScript, Vite Plus).
