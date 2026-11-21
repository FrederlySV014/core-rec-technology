# Sprint 6: Compras y Proveedores — Cotizaciones, Órdenes de Compra y Recepción de Mercadería

## 1. Objetivo del Sprint

Implementar el ciclo completo de abastecimiento en el módulo `purchases` (proveedores, cotizaciones de compra, órdenes de compra y recepciones parciales o totales), garantizando el aislamiento por empresa y verificando que **únicamente las cantidades efectivamente recibidas generen ingresos al inventario y al Kardex**.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID | Título | Estructura (Como / Quiero / Para) | Criterios de Aceptación | Dependencias |
| :--- | :--- | :--- | :--- | :--- |
| **HU37** | Gestionar directorio de proveedores | **Como** Responsable de Compras<br/>**Quiero** registrar y mantener proveedores con RUC/DNI, contacto y plazo de crédito<br/>**Para** emitir cotizaciones y órdenes de compra con datos comerciales consistentes. | 1. Índice parcial único `(document_type, document_number)` aislado por empresa.<br/>2. Impide eliminar proveedores con cotizaciones u órdenes asociadas (solo desactivación). | HU27 |
| **HU38** | Registrar cotizaciones y órdenes de compra | **Como** Responsable de Compras<br/>**Quiero** crear cotizaciones de compra, convertirlas a órdenes de compra y aprobarlas<br/>**Para** planificar y autorizar el abastecimiento sin alterar prematuramente las existencias. | 1. Genera correlativos secuenciales `COTC-XXXXXX` y `OC-XXXXXX` con cálculo de subtotal e IGV.<br/>2. Ninguna cotización u orden de compra (en borrador o aprobada) genera movimientos en `product_stocks` ni `stock_movements`.<br/>3. Impide anular órdenes que ya registren mercadería recibida. | HU37 |
| **HU39** | Registrar recepciones de mercadería con ingreso al Kardex | **Como** Almacenero / Responsable de Compras<br/>**Quiero** recibir parcial o totalmente los productos de una orden de compra aprobada<br/>**Para** que únicamente las cantidades recibidas ingresen al almacén y actualicen el Kardex y costo de referencia. | 1. Solo permite recibir sobre órdenes en estado `approved` o `partially_received`.<br/>2. Rechaza cantidades que superen el saldo pendiente por ítem (HTTP 422).<br/>3. Registra `REC-XXXXXX`, actualiza el estado de la OC (`partially_received` / `received`) e invoca `InventoryStockService` con `StockMovementType::Purchase`. | HU27, HU38 |

---

## 2. Tablero KANBAN

- [x] **TASK-601:** Crear migración tenant `2026_11_21_000011_create_purchases_tables.php` y registrar privilegios DML en `TenantProvisioningService`.
- [x] **TASK-602:** Implementar enums (`PurchaseQuoteStatus`, `PurchaseOrderStatus`) y 7 modelos Eloquent tenant en `app/Modules/Purchases`.
- [x] **TASK-603:** Desarrollar servicios `PurchaseQuoteService`, `PurchaseOrderService` y `PurchaseReceiptService` con bloqueo pesimista e ingreso estricto por cantidad recibida.
- [x] **TASK-604:** Implementar `SupplierController`, `PurchaseController`, FormRequests y rutas protegidas con `purchases.orders.view` / `purchases.orders.manage`.
- [x] **TASK-605:** Construir vista React `resources/js/pages/company/purchases/index.tsx` e incorporar enlace en `AppSidebar`.
- [x] **TASK-606:** Redactar pruebas en `PurchasesWorkflowTest.php` y validar con PHPStan Nivel 7, Pint, TypeScript, Biome y Vite Plus.
