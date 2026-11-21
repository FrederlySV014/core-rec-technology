# Sprint 5: Inventario Avanzado — Ajustes, Devoluciones, Conteos Físicos, Kardex y Alertas de Stock

## 1. Objetivo del Sprint

Consolidar el control físico y auditable de existencias del módulo de Inventarios implementando ajustes manuales, devoluciones de clientes y a proveedores, transferencias entre almacenes desde UI, sesiones de conteo físico con conciliación automática al Kardex, alertas configurables de stock (agotado, stock bajo y sobrestock) y verificación matemática de consistencia de movimientos.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID | Título | Estructura (Como / Quiero / Para) | Criterios de Aceptación | Dependencias |
| :--- | :--- | :--- | :--- | :--- |
| **HU34** | Registrar devoluciones y transferencias de inventario | **Como** Jefe de Almacén<br/>**Quiero** registrar devoluciones de clientes, devoluciones a proveedores y transferencias entre sedes<br/>**Para** reflejar con trazabilidad exacta el ingreso o salida real de mercadería. | 1. Soporta `return_in` (reingreso de cliente) y `return_out` (salida a proveedor) impidiendo saldos negativos.<br/>2. Registra `reference_type` (`customer_return` / `supplier_return`) en `stock_movements`.<br/>3. Permite transferir stock entre dos almacenes activos en una sola transacción atómica vía `POST /inventory/transfer`. | HU27 |
| **HU35** | Ejecutar conteos físicos con conciliación al Kardex | **Como** Jefe de Almacén<br/>**Quiero** abrir sesiones de conteo físico por almacén, ingresar las existencias reales y cerrar el conteo conciliando diferencias<br/>**Para** alinear el stock del sistema con el inventario físico real de forma auditable. | 1. Genera correlativo secuencial `CF-XXXXXX` capturando el stock teórico de productos físicos activos.<br/>2. Impide cerrar el conteo si algún ítem no tiene cantidad contada.<br/>3. Al completar, recalcula diferencias contra el stock en vivo y genera movimientos `count_in` o `count_out` solo donde existan variaciones.<br/>4. Permite anular conteos en progreso sin alterar existencias. | HU27 |
| **HU36** | Configurar alertas de stock y auditar consistencia del Kardex | **Como** Administrador / Auditor de Inventario<br/>**Quiero** configurar umbrales mínimos/máximos, filtrar el Kardex y comprobar la consistencia matemática entre movimientos y saldos<br/>**Para** anticipar quiebres de stock y garantizar que el Kardex no presente descuadres. | 1. Permite definir `min_quantity` y `max_quantity` por producto/almacén clasificando alertas en `out_of_stock`, `low_stock` y `over_stock`.<br/>2. El Kardex permite filtrar por almacén, tipo de movimiento y fechas.<br/>3. El endpoint `GET /inventory/consistency` valida la cadena cronológica de `stock_movements` y su cuadre exacto contra `product_stocks`, detectando cualquier alteración fuera de banda. | HU27, HU34, HU35 |

---

## 2. Tablero KANBAN

- [x] **TASK-501:** Crear migración tenant `2026_11_21_000010_create_inventory_counts_tables.php` y otorgar privilegios DML en `TenantProvisioningService`.
- [x] **TASK-502:** Ampliar `StockMovementType` (`return_in`, `return_out`, `count_in`, `count_out`) y crear `InventoryCountStatus`.
- [x] **TASK-503:** Implementar modelos `InventoryCount`, `InventoryCountItem` y métodos de alerta (`isOverStock`, `alertLevel`) en `ProductStock`.
- [x] **TASK-504:** Ampliar `InventoryStockService` con `recordReturn()` y `verifyConsistency()` e implementar `InventoryCountService`.
- [x] **TASK-505:** Implementar FormRequests y controladores (`InventoryStockController`, `InventoryCountController`) y registrar rutas bajo `/app/{company:slug}/inventory`.
- [x] **TASK-506:** Actualizar vista SPA `resources/js/pages/company/inventory/index.tsx` (corrección `type`, pestañas de alertas y conteos, modales de transferencia/umbrales/consistencia y filtros de Kardex).
- [x] **TASK-507:** Redactar y ejecutar pruebas automatizadas en `InventoryAdvancedTest.php` y `InventoryStockTest.php`.
- [x] **TASK-508:** Verificar calidad con PHPStan Nivel 7, Pint, TypeScript, Biome y compilar con Vite Plus.
