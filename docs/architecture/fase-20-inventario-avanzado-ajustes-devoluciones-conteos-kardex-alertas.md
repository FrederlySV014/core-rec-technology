# Fase 20: Inventario Avanzado — Ajustes, Devoluciones, Conteos Físicos, Kardex y Alertas de Stock

## 1. Resumen de Arquitectura y Alcance

La **Fase 20** (Sprint 5) consolida el módulo de **Gestión de Inventarios (`app/Modules/Inventory`)** en la base de datos comercial independiente de cada empresa (`rec_tenant_{company_id}`), incorporando las capacidades operativas y de auditoría exigidas para el control integral de existencias:

- **Ajustes y Devoluciones Tipificadas (`StockMovementType`):** Ampliación del catálogo de movimientos del Kardex inmutable con soporte explícito para devoluciones de clientes (`return_in`, referencia `customer_return`), devoluciones a proveedores (`return_out`, referencia `supplier_return`) y conciliaciones de conteos físicos (`count_in`, `count_out`).
- **Transferencias entre Almacenes vía HTTP:** Endpoint transaccional (`POST /app/{company:slug}/inventory/transfer`) que registra atómicamente `transfer_out` y `transfer_in` con bloqueo pesimista de fila (`lockForUpdate()`).
- **Conteos Físicos y Conciliación (`inventory_counts` e `inventory_count_items`):** Ciclo completo de toma de inventario físico por almacén (`in_progress → completed / cancelled`) con correlativo secuencial (`CF-000001`), captura del stock teórico, ingreso de cantidades físicas, recálculo contra stock en vivo al cierre y generación automática de movimientos `count_in`/`count_out` únicamente por las diferencias detectadas.
- **Alertas de Stock Multinivel (`ProductStock`):** Configuración de umbrales mínimos y máximos por producto y almacén (`POST /app/{company:slug}/inventory/thresholds`), con clasificación automática de alertas en tres niveles: `out_of_stock` (agotado), `low_stock` (bajo mínimo) y `over_stock` (sobrestock).
- **Kardex Filtrable y Auditoría de Consistencia Matemática (`verifyConsistency`):** Filtros en el Kardex por almacén, tipo de movimiento y rango de fechas, junto con un verificador de integridad (`GET /app/{company:slug}/inventory/consistency`) que valida dos invariantes:
    1. **Integridad de cadena cronológica:** cada movimiento cumple `previous_quantity == saldo_anterior` y `new_quantity == previous_quantity ± quantity`.
    2. **Cuadre de saldos:** el balance final reconstruido desde el Kardex coincide exactamente con `product_stocks.current_quantity`.

---

## 2. Esquema de Base de Datos Comercial (PostgreSQL Tenant)

Migración: [`2026_11_21_000010_create_inventory_counts_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000010_create_inventory_counts_tables.php)

- **`inventory_counts`:** `count_number` (único `CF-XXXXXX`), `warehouse_id` (FK `restrictOnDelete`), `status` (`in_progress`, `completed`, `cancelled`), `notes`, `user_id`, `completed_by`, `completed_at`.
- **`inventory_count_items`:** `inventory_count_id` (FK `cascadeOnDelete`), `product_id` (FK `restrictOnDelete`), `system_quantity`, `counted_quantity`, `difference`, `notes` y restricción única `(inventory_count_id, product_id)`.
- **Privilegios DML en Aprovisionamiento:** Ambas tablas se registran en `$erpTables` dentro de [`TenantProvisioningService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/TenantProvisioningService.php) para conceder permisos estrictos DML al rol `rec_app_{id}`.

---

## 3. Servicios de Dominio y Endpoints

- [`InventoryStockService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Services/InventoryStockService.php):
    - `recordReturn()`: registra devoluciones de cliente o proveedor validando disponibilidad de stock en salidas.
    - `verifyConsistency()`: audita pares `(product_id, warehouse_id)` y reporta cualquier discrepancia (`chain_previous_mismatch`, `movement_math_mismatch`, `stock_balance_mismatch`).
    - `setThresholds()`: valida y persiste límites `min_quantity` y `max_quantity`.
- [`InventoryCountService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Services/InventoryCountService.php):
    - `startCount()`, `updateCountItems()`, `completeCount()` y `cancelCount()` protegidos con transacciones y `lockForUpdate()`.
- **Rutas registradas en [`routes/web.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/routes/web.php)** bajo `/app/{company:slug}/inventory`:
    - `POST /adjust` (ajustes y devoluciones) — permiso `inventory.stock.adjust,mutable`
    - `POST /transfer` (transferencia entre almacenes) — permiso `inventory.stock.adjust,mutable`
    - `POST /thresholds` (umbrales mín/máx) — permiso `inventory.stock.adjust,mutable`
    - `GET /kardex/{product}` (Kardex con filtros + consistencia del producto) — permiso `inventory.stock.view,read_only`
    - `GET /consistency` (auditoría global/filtrada de consistencia) — permiso `inventory.stock.view,read_only`
    - `POST /counts`, `GET /counts/{count}`, `PUT /counts/{count}/items`, `POST /counts/{count}/complete`, `POST /counts/{count}/cancel`.

---

## 4. Interfaz SPA (React 19 / Inertia v3)

En [`resources/js/pages/company/inventory/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/inventory/index.tsx):

- Corrección del campo de formulario `movement_type` → `type` en el modal de ajustes, incorporando devoluciones (`return_in` / `return_out`).
- Nuevas pestañas operativas: **Alertas de Stock** (agotado, bajo mínimo y sobrestock) y **Conteos Físicos** (listado y modal de conciliación en vivo).
- Nuevos modales de **Transferencia entre Almacenes**, **Umbrales de Alerta (Mín/Máx)** y **Auditoría de Consistencia de Movimientos**.
- Filtros por almacén y tipo de operación e indicador de consistencia en el modal de **Kardex Físico Valorado**.
