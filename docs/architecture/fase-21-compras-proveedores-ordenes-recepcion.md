# Fase 21: Compras y Proveedores — Cotizaciones, Órdenes de Compra y Recepción de Mercadería

## 1. Resumen de Arquitectura y Alcance

La **Fase 21** (Sprint 5) incorpora el módulo **Compras y Proveedores (`app/Modules/Purchases`)** dentro de cada base de datos comercial aislada (`rec_tenant_{company_id}`), garantizando la trazabilidad del abastecimiento y la regla estricta de afectación de inventario:

- **Directorio de Proveedores (`suppliers`):** Registro de personas jurídicas y naturales con documento de identidad (`ruc`, `dni`, `ce`, `passport`, `other`), índice parcial único por `(document_type, document_number)`, datos de contacto y plazo de crédito (`payment_terms_days`).
- **Cotizaciones de Compra (`purchase_quotes` / `purchase_quote_items`):** Solicitudes y ofertas comerciales con correlativo `COTC-XXXXXX`, cálculo tributario (18% IGV según clasificación del producto) y conversión atómica a Orden de Compra (`POST /purchases/quotes/{quote}/convert`).
- **Órdenes de Compra (`purchase_orders` / `purchase_order_items`):** Flujo de estados controlado (`draft → approved → partially_received → received / cancelled`) con correlativo `OC-XXXXXX` y protección contra anulación cuando ya exista mercadería recibida.
- **Recepción de Mercadería (`purchase_receipts` / `purchase_receipt_items`):** Correlativo `REC-XXXXXX`, soporte de recepciones totales o parciales contra órdenes aprobadas, validación del saldo pendiente con bloqueo pesimista (`lockForUpdate()`) e **ingreso atómico al inventario (`StockMovementType::Purchase`) estrictamente por las cantidades recibidas**.

---

## 2. Base de Datos y Aprovisionamiento

- **Migración Tenant:** [`2026_11_21_000011_create_purchases_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000011_create_purchases_tables.php) crea las 7 tablas del módulo (`suppliers`, `purchase_quotes`, `purchase_quote_items`, `purchase_orders`, `purchase_order_items`, `purchase_receipts`, `purchase_receipt_items`).
- **Privilegios DML:** Las 7 tablas se registraron en `$erpTables` dentro de [`TenantProvisioningService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/TenantProvisioningService.php) para conceder permisos DML mínimos al rol `rec_app_{id}`.

---

## 3. Regla de Negocio Verificada: Solo Recepciones Ingresan al Inventario

1. `PurchaseQuoteService::createQuote()` y `convertToOrder()` **no invocan** `InventoryStockService`.
2. `PurchaseOrderService::createOrder()` y `approveOrder()` **no invocan** `InventoryStockService`.
3. `PurchaseReceiptService::recordReceipt()` valida que la orden esté en estado `approved` o `partially_received`, impide sobrepasar el pendiente (`ordered_quantity - received_quantity`), registra `purchase_receipt_items`, incrementa `purchase_order_items.received_quantity`, actualiza `products.cost_price` e invoca `InventoryStockService::recordMovement()` con `StockMovementType::Purchase`, `referenceType: 'purchase_receipt'` y `referenceId: $receipt->id`.

---

## 4. Rutas, Permisos e Interfaz SPA

- **Permisos reutilizados del módulo `purchases`:** `purchases.orders.view` (`read_only`) y `purchases.orders.manage` (`mutable`).
- **Rutas en [`routes/web.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/routes/web.php):** `/app/{company:slug}/purchases` (índice, proveedores CRUD, cotizaciones y conversión, órdenes de compra con aprobación/anulación y recepciones).
- **Interfaz SPA:** [`resources/js/pages/company/purchases/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/purchases/index.tsx) y enlace **Compras y Proveedores** en [`app-sidebar.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/components/app-sidebar.tsx).
