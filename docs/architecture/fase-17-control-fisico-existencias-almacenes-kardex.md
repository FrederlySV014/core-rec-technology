# Fase 17: Control Físico de Existencias por Almacén, Movimientos de Kardex y Valuación

## 1. Resumen de Arquitectura y Alcance

La **Fase 17** implementa la infraestructura física de inventario para el **Sistema de Gestión Comercial Multiempresa**, asegurando el control estricto de existencias, trazabilidad de movimientos y valoración económica de inventarios:

- **Directorio de Almacenes y Sucursales (`warehouses`):** Múltiples sedes por empresa con código identificador, nombre, dirección, estado y designación de almacén principal predeterminado.
- **Saldos de Stock por Almacén (`product_stocks`):** Control cuantitativo por sede física con seguimiento de stock mínimo para alertas tempranas y cálculo de `isLowStock()`.
- **Kardex Permanente e Inmutable (`stock_movements`):** Libro mayor de movimientos que registra compras, ventas, ajustes manuales positivos/negativos, mermas y transferencias internas, guardando snapshots del balance anterior y posterior.
- **Motor Transaccional Seguro (`InventoryStockService`):** Ejecución bajo transacciones de base de datos con bloqueo de fila (`lockForUpdate()`) para evitar condiciones de carrera en entornos concurrentes y prevenir saldos negativos.
- **Valuación de Inventarios:** Consolidación económica del valor total del inventario valorizado a costo (`cost_price`).

---

## 2. Decisiones de Diseño y Esquema de Base de Datos

### 2.1 Esquema de Base de Datos Comercial (PostgreSQL Tenant)

Migración: `database/migrations/tenant/2026_11_01_000008_create_warehouses_and_inventory_stock_tables.php`

1. **Tabla `warehouses` (Almacenes y Sucursales):**

    ```sql
    CREATE TABLE warehouses (
        id BIGSERIAL PRIMARY KEY,
        code VARCHAR(50) NOT NULL,
        name VARCHAR(255) NOT NULL,
        address VARCHAR(500) NULL,
        is_default BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE UNIQUE INDEX idx_warehouses_code_unique ON warehouses (code);
    ```

2. **Tabla `product_stocks` (Saldos por Almacén):**

    ```sql
    CREATE TABLE product_stocks (
        id BIGSERIAL PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        warehouse_id BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
        current_quantity NUMERIC(14, 4) NOT NULL DEFAULT 0.0000,
        min_stock NUMERIC(14, 4) NOT NULL DEFAULT 0.0000,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE UNIQUE INDEX idx_product_stocks_unique ON product_stocks (product_id, warehouse_id);
    ```

3. **Tabla `stock_movements` (Kardex Permanente):**
    ```sql
    CREATE TABLE stock_movements (
        id BIGSERIAL PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
        warehouse_id BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
        movement_type VARCHAR(30) NOT NULL,
        quantity NUMERIC(14, 4) NOT NULL,
        previous_quantity NUMERIC(14, 4) NOT NULL,
        resulting_quantity NUMERIC(14, 4) NOT NULL,
        unit_cost NUMERIC(14, 4) NULL,
        reference_document VARCHAR(100) NULL,
        notes TEXT NULL,
        user_id BIGINT NULL,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE INDEX idx_stock_movements_product ON stock_movements (product_id);
    CREATE INDEX idx_stock_movements_warehouse ON stock_movements (warehouse_id);
    ```

### 2.2 Privilegios en Base Central y Base Comercial

- **Migración Central:** `database/migrations/2026_11_01_000004_add_inventory_stock_permissions_to_central.php` incorporó los permisos `inventory.stock.view`, `inventory.stock.adjust` e `inventory.warehouses.manage`.
- **TenantProvisioningService:** Inclusión de `'warehouses'`, `'product_stocks'` y `'stock_movements'` en `$erpTables` con asignación automática de privilegios DML al aprovisionar o migrar empresas.

---

## 3. Lógica de Dominio y Servicio Transaccional

### 3.1 Tipología de Movimientos (`StockMovementType`)

- `Purchase`: Entrada por compra a proveedores (+).
- `Sale`: Salida por venta comercial en mostrador / POS (-).
- `AdjustmentIn`: Ajuste manual positivo por regularización de inventario (+).
- `AdjustmentOut`: Ajuste manual negativo por desbalance (+).
- `Waste`: Salida por merma, rotura o vencimiento (-).
- `TransferIn` / `TransferOut`: Movimientos de traslado entre almacenes de la misma empresa.

### 3.2 Servicio Transaccional `InventoryStockService`

Ubicación: [`app/Modules/Inventory/Services/InventoryStockService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Services/InventoryStockService.php)

- **Bloqueo Pesimista (`lockForUpdate`):** Garantiza que dos transacciones simultáneas no lean el mismo balance inicial al actualizar stock.
- **Validación Anti-Saldo Negativo:** Si un movimiento restaría más existencias de las disponibles, arroja una excepción de validación impidiendo la operación.
- **Registro de Auditoría en Kardex:** Genera una fila en `stock_movements` registrando la cantidad, balance previo, balance resultante, costo unitario, usuario responsable y documento de referencia.

---

## 4. Controladores e Interfaz de Usuario

- **`WarehouseController`:** CRUD de almacenes con designación de sede predeterminada y validación de borrado restrictivo.
- **`InventoryStockController`:**
    - Consulta general de inventarios consolidados por sede y alertas de stock bajo.
    - Registro de ajustes de stock (`recordAdjustment`).
    - Consulta del historial de Kardex filtrable por producto, almacén y tipo de movimiento.
- **Vista React ([`resources/js/pages/company/inventory/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/inventory/index.tsx)):**
    - 4 Tarjetas de Métricas: Total Unidades en Stock, Inventario Valorado en Soles (S/), Productos en Alerta Crítica y Sedes Activas.
    - Pestaña **Existencias por Almacén** con tabla reactiva y badges de estado de stock.
    - Pestaña **Historial de Kardex** con detalle inmutable de cada transacción.
    - Pestaña **Sedes y Almacenes** para mantenimiento de locales.
    - Diálogo interactivo para registrar ajustes de inventario con previsualización del balance final resultante.

---

## 5. Verificación y Pruebas Automatizadas

- **Suite Pest ([`InventoryStockTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/InventoryStockTest.php)):** 5 pruebas de integración verificando almacenes por defecto, ajustes positivos, prevención de saldo negativo, historial de Kardex y permisos de usuario.
- **Calidad de Código:** PHPStan Nivel 7 (0 errores), Biome linter/formatter y compilación con Vite Plus.
