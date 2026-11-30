# Fase 18: Directorio de Clientes Comerciales y Terminal de Ventas Simples (POS / Mostrador)

## 1. Resumen de Arquitectura y Alcance

La **Fase 18** introduce el ciclo de ventas comercial en mostrador (punto de venta / POS) para el **Sistema de Gestión Comercial Multiempresa**, conectando la gestión de clientes con la facturación y la afectación automática de inventarios:

- **Directorio Comercial de Clientes (`customers`):** Registro de clientes naturales o jurídicos clasificados por documento de identidad según estándar peruano (DNI, RUC, Carnet de Extranjería, Pasaporte, Cédula), datos de contacto, dirección y estado.
- **Terminal de Ventas en Mostrador (POS / `sales_orders`):** Registro ágil de ventas en mostrador con numeración correlativa secuencial (`V-000001`), selección de almacén de despacho, lista de precios aplicable y cliente asociado o cliente genérico (_Clientes Varios_).
- **Canasta de Compras Reactiva:** Interfaz dinámica con cálculo en tiempo real de base imponible, impuesto IGV (18%) o inafecto, y total general.
- **Deducción Atómica de Stock:** Cada venta ejecutada reduce automáticamente las existencias físicas del almacén seleccionado mediante `InventoryStockService` con movimiento de Kardex tipo `Sale`.
- **Comprobante / Ticket de Venta:** Modal con diseño de ticket térmico listo para impresión directa (`window.print()`).

---

## 2. Decisiones de Diseño y Esquema de Base de Datos

### 2.1 Esquema de Base de Datos Comercial (PostgreSQL Tenant)

Migración: `database/migrations/tenant/2026_11_01_000009_create_customers_and_sales_tables.php`

1. **Tabla `customers` (Directorio de Clientes):**

    ```sql
    CREATE TABLE customers (
        id BIGSERIAL PRIMARY KEY,
        document_type VARCHAR(20) NOT NULL,
        document_number VARCHAR(30) NOT NULL,
        name VARCHAR(255) NOT NULL,
        trade_name VARCHAR(255) NULL,
        phone VARCHAR(50) NULL,
        email VARCHAR(255) NULL,
        address VARCHAR(500) NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE UNIQUE INDEX idx_customers_doc_unique ON customers (document_type, document_number);
    ```

2. **Tabla `sales_orders` (Cabecera de Órdenes de Venta):**

    ```sql
    CREATE TABLE sales_orders (
        id BIGSERIAL PRIMARY KEY,
        order_number VARCHAR(50) NOT NULL,
        customer_id BIGINT NULL REFERENCES customers(id) ON DELETE RESTRICT,
        warehouse_id BIGINT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
        price_list_id BIGINT NULL REFERENCES price_lists(id) ON DELETE SET NULL,
        subtotal NUMERIC(14, 4) NOT NULL DEFAULT 0.0000,
        tax_amount NUMERIC(14, 4) NOT NULL DEFAULT 0.0000,
        total_amount NUMERIC(14, 4) NOT NULL DEFAULT 0.0000,
        payment_method VARCHAR(30) NOT NULL DEFAULT 'cash',
        status VARCHAR(30) NOT NULL DEFAULT 'completed',
        notes TEXT NULL,
        user_id BIGINT NULL,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE UNIQUE INDEX idx_sales_orders_number_unique ON sales_orders (order_number);
    ```

3. **Tabla `sales_order_items` (Detalle de Ítems Vendidos):**
    ```sql
    CREATE TABLE sales_order_items (
        id BIGSERIAL PRIMARY KEY,
        sales_order_id BIGINT NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
        product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
        sku VARCHAR(100) NOT NULL,
        name VARCHAR(255) NOT NULL,
        unit_code VARCHAR(20) NOT NULL,
        quantity NUMERIC(14, 4) NOT NULL,
        unit_price NUMERIC(14, 4) NOT NULL,
        subtotal NUMERIC(14, 4) NOT NULL,
        tax_amount NUMERIC(14, 4) NOT NULL,
        total_amount NUMERIC(14, 4) NOT NULL,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    ```

### 2.2 Privilegios en Base Central y Base Comercial

- **Migración Central:** `database/migrations/2026_11_01_000005_add_sales_customers_view_permission_to_central.php` incorporando `sales.customers.view`.
- **Permisos en Semilleros Centrales:** Inclusión de `sales.orders.view`, `sales.orders.create`, `sales.orders.cancel`, `sales.customers.view` y `sales.customers.manage` asignados al módulo `sales`.
- **TenantProvisioningService:** Tablas `'customers'`, `'sales_orders'` y `'sales_order_items'` añadidas a `$erpTables` con asignación automática de privilegios DML para cada empresa.

---

## 3. Lógica de Negocio y Servicio Transaccional de Ventas

### 3.1 Enums de Dominio

- **`DocumentType`:** `Dni` (8 dígitos), `Ruc` (11 dígitos), `Ce` (Carnet de Extranjería), `Passport`, `Other`.
- **`PaymentMethod`:** `Cash` (Efectivo), `Card` (Tarjeta Débito/Crédito), `YapePlin` (Billetera Digital), `Transfer` (Transferencia Bancaria), `Other`.
- **`SalesOrderStatus`:** `Completed` (Concluida), `Cancelled` (Anulada).

### 3.2 Servicio Transaccional `SalesOrderService`

Ubicación: [`app/Modules/Sales/Services/SalesOrderService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Services/SalesOrderService.php)

- **Generación Correlativa:** Formato secuencial `V-XXXXXX` calculado atómicamente a partir de la última orden de la empresa.
- **Evaluación Tributaria:** Cada línea procesa el precio, calcula si el producto incluye o no IGV según su configuración tributaria SUNAT (`TaxClassification`), y consolida la base imponible y el impuesto de la venta.
- **Afectación de Kardex:** Por cada producto registrado en la orden, se invoca a `InventoryStockService::recordMovement` con tipo `StockMovementType::Sale`, descontando el stock del almacén especificado y vinculando el código de la orden como documento de referencia.

---

## 4. Controladores e Interfaz de Usuario

- **`CustomerController`:** CRUD de clientes comerciales con validación de unicidad de documento dentro de la empresa y búsqueda reactiva.
- **`SalesOrderController`:** Carga del terminal POS con productos activos, listas de precios, almacenes y clientes, más endpoint transaccional de registro de orden (`POST /sales`).
- **Vistas React:**
    - [`resources/js/pages/company/customers/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/customers/index.tsx): Directorio con 3 tarjetas KPI, tabla interactiva y modal de alta/edición.
    - [`resources/js/pages/company/sales/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/sales/index.tsx): Terminal POS con canasta interactiva, selector de forma de pago, pestaña de historial de ventas y ticket de impresión rápida.

---

## 5. Verificación y Pruebas Automatizadas

- **Suite Pest ([`SalesOrderTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/SalesOrderTest.php)):** 5 pruebas de integración con 41 aserciones cubriendo clientes, creación de ventas POS, afectación de stock en Kardex, validación de stock insuficiente y control de permisos de usuario.
- **Calidad de Código:** PHPStan Nivel 7 (0 errores), Biome linter/formatter (0 errores), TypeScript (0 errores) y compilación Vite Plus.
