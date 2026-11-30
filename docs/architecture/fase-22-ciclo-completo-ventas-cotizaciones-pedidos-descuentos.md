# Fase 22: Ciclo Completo de Ventas — Cotizaciones, Pedidos, Descuentos, Impuestos y Reglas de Stock

## 1. Resumen de Arquitectura y Alcance

La **Fase 22** (Sprint 5) amplía el módulo de **Ventas (`app/Modules/Sales`)** evolucionando desde un POS inmediato hacia el ciclo comercial completo manteniendo 100% de retrocompatibilidad:

- **Cotizaciones de Venta (`sales_quotes` / `sales_quote_items`):** Emisión con correlativo `COTV-XXXXXX`, fecha de vigencia, precios efectivos por lista, descuentos por línea/globales y conversión atómica a Pedido (Borrador) o Venta Directa (`POST /sales/quotes/{quote}/convert`). Nunca afectan el inventario.
- **Motor de Cálculo de Descuentos e Impuestos (`SalesCalculationService`):**
    - Descuento por línea (`discount_percent` o `discount_amount`).
    - Descuento global (`none`, `percentage` o `fixed`) prorrateado proporcionalmente sobre las líneas para conservar exactitud tributaria SUNAT (`Taxable18`, `Exempt`, `Unaffected`, con o sin IGV incluido).
- **Ciclo de Vida de Pedidos y Reglas de Stock (`SalesOrderService`):**
    - `draft` (`stock_deducted = false`): pedido registrado sin tocar inventario.
    - `confirmed` (`stock_deducted = true`): confirmación atómica con validación y rebaja de stock (`StockMovementType::Sale`).
    - `completed` (`stock_deducted = true`): venta completada (descuenta solo si `stock_deducted` era `false`, evitando rebajas duplicadas).
    - `cancelled`: anulación protegida por `sales.orders.cancel` que revierte automáticamente el stock mediante `StockMovementType::ReturnIn` (`reference_type = sales_order_cancellation`) únicamente si la orden había descontado existencias.

---

## 2. Base de Datos y Aprovisionamiento

- **Migración Tenant:** [`2026_11_21_000012_extend_sales_and_create_sales_quotes_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000012_extend_sales_and_create_sales_quotes_tables.php).
- **Privilegios DML:** `sales_quotes` y `sales_quote_items` añadidas a `$erpTables` en [`TenantProvisioningService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/TenantProvisioningService.php).

---

## 3. Rutas y Permisos

Registradas en [`routes/web.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/routes/web.php) bajo `/app/{company:slug}/sales`:

- `POST /sales` (`sales.orders.create,mutable`): soporta `order_mode` (`direct_sale`, `draft`, `confirmed`), `discount_type`, `discount_value` y descuentos por ítem.
- `POST /sales/quotes` y `POST /sales/quotes/{quote}/convert` (`sales.orders.create,mutable`).
- `POST /sales/{order}/confirm` y `POST /sales/{order}/complete` (`sales.orders.create,mutable`).
- `POST /sales/{order}/cancel` (`sales.orders.cancel,mutable`).
