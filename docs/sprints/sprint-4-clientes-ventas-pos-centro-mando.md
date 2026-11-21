# Sprint 4: Gestión Comercial — Directorio de Clientes, Terminal de Ventas POS y Centro de Mando Operativo

## 1. Objetivo del Sprint

Culminar el ciclo operativo del Sistema de Gestión Comercial Multiempresa mediante el desarrollo de la gestión de clientes según la clasificación de identidad nacional (DNI, RUC, CE, Pasaporte), el terminal de ventas en mostrador (Punto de Venta / POS) con canasta de compras reactiva, liquidación tributaria automática (base imponible e IGV del 18%), comprobante térmico con vista de impresión y afectación atómica de existencias en el Kardex inmutable; consolidando la experiencia en un Centro de Mando Comercial (`workspace.tsx`) con indicadores clave de rendimiento (KPIs) en tiempo real, alertas de existencias críticas, registro de transacciones recientes y un hub de accesos directos condicionado a la matriz de permisos comerciales.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID | Título | Estructura (Como / Quiero / Para) | Criterios de Aceptación | Dependencias (ID de historias de las que depende) |
| :--- | :--- | :--- | :--- | :--- |
| **HU28** | Registrar cliente comercial | **Como** Vendedor / Cajero de la Empresa<br/>**Quiero** registrar y mantener la información de clientes comerciales clasificándolos por tipo de documento (DNI, RUC, CE, Pasaporte)<br/>**Para** individualizar las ventas, personalizar la atención y contar con los datos fiscales de facturación. | 1. Valida el tipo y longitud del documento de identidad según la norma peruana (DNI 8 dígitos, RUC 11 dígitos).<br/>2. Impide duplicar el mismo número de documento dentro de la base de datos de la empresa mediante índice parcial único.<br/>3. Registra datos de razón social, nombre comercial, teléfono, correo y dirección de entrega.<br/>4. Permite activar o desactivar clientes sin afectar el historial de comprobantes emitidos con anterioridad. | HU01 |
| **HU29** | Operar terminal de venta en mostrador (POS) | **Como** Cajero Comercial de Mostrador<br/>**Quiero** disponer de un terminal de punto de venta ágil con buscador rápido de productos, selector de cliente y selector de sede<br/>**Para** atender y despachar compras presenciales en mostrador con máxima fluidez y precisión. | 1. Permite seleccionar el almacén de despacho físico, la lista de precios aplicable y el cliente (o cliente genérico *Clientes Varios*).<br/>2. Filtra dinámicamente productos activos mostrando stock disponible en la sede seleccionada, precio unitario y miniatura de foto.<br/>3. La canasta de compras reactiva permite modificar cantidades y eliminar ítems con actualización instantánea de importes.<br/>4. Ofrece selector de múltiples medios de pago (`cash`, `card`, `yape_plin`, `transfer`). | HU07, HU22, HU27 |
| **HU30** | Calcular liquidación tributaria de la venta | **Como** Cajero Comercial de Mostrador<br/>**Quiero** que el sistema calcule en tiempo real la base imponible y el importe del IGV (18%)<br/>**Para** asegurar que la liquidación económica del comprobante cumpla con las disposiciones fiscales de la SUNAT. | 1. Identifica automáticamente si cada ítem es Gravado, Exonerado o Inafecto según su configuración tributaria.<br/>2. Calcula con precisión matemática el subtotal acumulado, el impuesto total (IGV) y el total general a pagar.<br/>3. Si el producto tiene configurado el precio con IGV incluido, realiza la segregación tributaria dividiendo entre 1.18.<br/>4. Refleja el desglose de importes en la canasta de compras antes de confirmar la venta. | HU24, HU29 |
| **HU31** | Emitir comprobante de venta e imprimir ticket | **Como** Cajero Comercial de Mostrador<br/>**Quiero** confirmar la transacción, generar un número de orden correlativo secuencial y visualizar el ticket para impresión directa<br/>**Para** formalizar la venta y entregar al cliente su comprobante físico o digital de compra. | 1. Genera un número de orden correlativo ascendente con prefijo de venta (`V-000001`) bloqueando duplicidades.<br/>2. Guarda en `sales_orders` y `sales_order_items` un snapshot inmutable de precios, impuestos y nombres de los productos.<br/>3. Despliega un modal con diseño de ticket térmico estándar listo para mandar a imprimir mediante `window.print()`.<br/>4. Blanquea la canasta y restablece el terminal POS para la siguiente transacción. | HU28, HU29, HU30 |
| **HU32** | Actualizar Kardex automático por venta | **Como** Jefe de Almacén e Inventarios<br/>**Quiero** que cada venta registrada descuente automáticamente las unidades físicas del almacén de despacho en el Kardex<br/>**Para** mantener el balance de stock sincronizado en tiempo real y evitar la sobreventa de existencias. | 1. Por cada ítem de la orden, invoca a `InventoryStockService` con tipo de movimiento `StockMovementType::Sale`.<br/>2. Asocia el número correlativo de la orden (`V-XXXXXX`) como documento de referencia del movimiento en Kardex.<br/>3. Si algún producto no cuenta con existencias suficientes en el almacén seleccionado, rechaza atómicamente toda la venta con error HTTP 422.<br/>4. Aplica bloqueo de fila (`lockForUpdate()`) para garantizar consistencia en entornos concurrentes. | HU27, HU31 |
| **HU33** | Monitorear centro de mando comercial | **Como** Propietario / Gerente de la Empresa Comercial<br/>**Quiero** acceder a un panel principal unificado (`workspace.tsx`) con métricas clave, alertas de existencias y accesos rápidos<br/>**Para** tener visibilidad total de las operaciones del día y ejecutar acciones críticas en un solo clic. | 1. Muestra 4 tarjetas de KPIs en tiempo real: Ventas de Hoy (S/), Facturación del Mes (S/), Inventario Valorado a costo (S/) y Alertas de Stock.<br/>2. Despliega la tabla operativa de "Alertas de Existencias Críticas" con los 5 productos con menor stock o agotados.<br/>3. Despliega el feed de "Últimas Ventas Realizadas" con las 5 transacciones más recientes, cliente, sede, monto y medio de pago.<br/>4. Dispone de un hub de accesos directos (Ventas POS, Ajustar Stock, Catálogo, Clientes, Sedes, Miembros) condicionado por permisos.<br/>5. Si la base de datos empresarial aún está en proceso de aprovisionamiento, renderiza un estado informativo elegante sin fallar la solicitud.<br/>6. Garantiza el aislamiento de conexiones en PostgreSQL desconectando y purgando el contexto en el bloque `finally`. | HU11, HU27, HU31 |

---

## 2. Tablero KANBAN (Estado Inicial — Pendientes)

Al iniciar el Sprint 4, se definieron y priorizaron las siguientes tareas técnicas en el backlog:

- [ ] **TASK-401:** Crear migración central para el permiso `sales.customers.view` y registrar permisos del módulo de ventas en semilleros centrales.
- [ ] **TASK-402:** Diseñar e implementar migración tenant para tablas `customers`, `sales_orders` y `sales_order_items`.
- [ ] **TASK-403:** Actualizar `TenantProvisioningService` otorgando privilegios DML sobre las tablas de clientes y ventas a `rec_app_{id}`.
- [ ] **TASK-404:** Crear enums de dominio comercial `DocumentType`, `PaymentMethod` y `SalesOrderStatus`.
- [ ] **TASK-405:** Implementar modelos Eloquent `Customer`, `SalesOrder` y `SalesOrderItem` vinculados a la base comercial.
- [ ] **TASK-406:** Desarrollar servicio transaccional `SalesOrderService` con correlativo secuencial, cálculo tributario y deducción atómica en Kardex.
- [ ] **TASK-407:** Implementar `CustomerController` con FormRequests `StoreCustomerRequest` y `UpdateCustomerRequest`.
- [ ] **TASK-408:** Implementar `SalesOrderController` con FormRequest `StoreSalesOrderRequest` usando validaciones `Rule::exists` tenant.
- [ ] **TASK-409:** Construir interfaz React `/app/{company:slug}/customers` con tarjetas KPI, tabla interactiva y modal de alta/edición.
- [ ] **TASK-410:** Construir interfaz React `/app/{company:slug}/sales` con Terminal POS, canasta reactiva, historial y modal de ticket térmico imprimible.
- [ ] **TASK-411:** Actualizar barra de navegación lateral `AppSidebar` incorporando accesos a *Ventas & POS* (`ShoppingCart`) y *Clientes* (`UserCheck`).
- [ ] **TASK-412:** Implementar controlador centralizado `CompanyWorkspaceController` con extracción de métricas operativas en vivo y fallback ante bases no aprovisionadas.
- [ ] **TASK-413:** Implementar bloque `finally` con `$this->tenantConnectionManager->disconnect()` para asegurar la purga inmediata de conexiones en el workspace.
- [ ] **TASK-414:** Rediseñar la vista principal `resources/js/pages/company/workspace.tsx` con 4 KPIs, hub de accesos directos y paneles de alertas y ventas.
- [ ] **TASK-415:** Redactar pruebas automatizadas en Pest en `SalesOrderTest.php` y `CompanyWorkspaceTest.php`.
- [ ] **TASK-416:** Ejecutar verificación integral con PHPStan (Nivel 7), Biome, Pint, TypeScript y compilación de producción con Vite Plus.

---

## 3. Incremento del Sprint (Entregables de Software)

### 3.1 Capa de Base de Datos Comercial (PostgreSQL Tenant)
- **Migración Central:** `2026_11_01_000005_add_sales_customers_view_permission_to_central.php` incorporando `sales.customers.view`.
- **Migración Tenant:** [`2026_11_01_000009_create_customers_and_sales_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_01_000009_create_customers_and_sales_tables.php) creando:
  - `customers`: Directorio comercial con índice parcial único para `(document_type, document_number)`.
  - `sales_orders`: Registro cabecera de ventas en mostrador con correlativo único `order_number` (`V-XXXXXX`).
  - `sales_order_items`: Detalle de líneas vendidas con snapshots inmutables de precios, costos e impuestos.
- **Privilegios DML en Aprovisionamiento:** Inclusión de las 3 tablas en `$erpTables` dentro de [`TenantProvisioningService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/TenantProvisioningService.php).

### 3.2 Lógica de Negocio y Servicios de Dominio
- **Enums de Dominio:** [`DocumentType.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Enums/DocumentType.php), [`PaymentMethod.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Enums/PaymentMethod.php) y [`SalesOrderStatus.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Enums/SalesOrderStatus.php).
- **Modelos Eloquent:** [`Customer.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Models/Customer.php), [`SalesOrder.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Models/SalesOrder.php) y [`SalesOrderItem.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Models/SalesOrderItem.php).
- **Motor Transaccional de Ventas:** [`SalesOrderService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Services/SalesOrderService.php) que orquesta la generación de correlativos, liquidación del IGV y descuento automático en existencias mediante [`InventoryStockService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Services/InventoryStockService.php).
- **Controlador de Espacio Comercial:** [`CompanyWorkspaceController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Companies/Http/Controllers/CompanyWorkspaceController.php) con extracción de métricas operativas en vivo y garantía de purga de conexiones en el bloque `finally`.

### 3.3 Vistas de Usuario en React / Inertia v3
- [`resources/js/pages/company/customers/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/customers/index.tsx): Directorio de clientes con tarjetas de métricas, filtros y modal CRUD.
- [`resources/js/pages/company/sales/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/sales/index.tsx): Terminal POS de ventas con catálogo filtrable, canasta reactiva, desglose de impuestos, historial de órdenes y modal de ticket térmico imprimible.
- [`resources/js/pages/company/workspace.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/workspace.tsx): Centro de Mando Comercial con 4 KPIs principales, alertas de existencias críticas, feed de ventas recientes y hub de accesos directos condicionados por permisos.
- [`resources/js/components/app-sidebar.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/components/app-sidebar.tsx): Menú lateral enriquecido con enlaces a *Ventas & Terminal POS* y *Clientes Comerciales*.

### 3.4 Métricas de Verificación y Calidad
- **Pruebas Automatizadas (Pest):**
  - [`SalesOrderTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/SalesOrderTest.php): 5 pruebas aprobadas, 41 aserciones (100% pasando).
  - [`CompanyWorkspaceTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/CompanyWorkspaceTest.php): 2 pruebas aprobadas, 48 aserciones (100% pasando).
  - [`TenantConnectionContextTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/TenantConnectionContextTest.php): 14 pruebas aprobadas ratificando el aislamiento estricto de conexiones.
- **Análisis Estático (PHPStan Nivel 7):** 0 errores.
- **Formateador y Linter (Biome):** 0 advertencias, 0 errores en 76 archivos (todos los 94 archivos formateados).
- **Laravel Pint:** Formato de código PSR-12 limpio.
- **Compilación de Producción (Vite Plus):** Bundles optimizados generados exitosamente (`workspace-D-Ah243S.js`, `sales-CMWQ36bD.js`, `customers-8DN0vN6Y.js`).

---

## 4. Tablero KANBAN (Estado Final — Terminados)

Al cierre del Sprint 4, la totalidad de las tareas técnicas planificadas fueron verificadas y pasaron a estado "TERMINADO":

- [x] **TASK-401:** Migración central para el permiso `sales.customers.view` y registro de permisos de ventas en semilleros centrales.
- [x] **TASK-402:** Migración tenant para tablas `customers`, `sales_orders` y `sales_order_items`.
- [x] **TASK-403:** Privilegios DML en `TenantProvisioningService` sobre las tablas de clientes y ventas.
- [x] **TASK-404:** Enums de dominio comercial `DocumentType`, `PaymentMethod` y `SalesOrderStatus`.
- [x] **TASK-405:** Modelos Eloquent `Customer`, `SalesOrder` y `SalesOrderItem` vinculados a la base comercial.
- [x] **TASK-406:** Servicio transaccional `SalesOrderService` con correlativo secuencial, liquidación tributaria y descuento en Kardex.
- [x] **TASK-407:** `CustomerController` con FormRequests `StoreCustomerRequest` y `UpdateCustomerRequest`.
- [x] **TASK-408:** `SalesOrderController` con FormRequest `StoreSalesOrderRequest` usando validaciones tenant.
- [x] **TASK-409:** Interfaz React `/app/{company:slug}/customers` con tarjetas KPI, tabla interactiva y modal de alta/edición.
- [x] **TASK-410:** Interfaz React `/app/{company:slug}/sales` con Terminal POS, canasta reactiva, historial y modal de ticket imprimible.
- [x] **TASK-411:** Menú lateral `AppSidebar` con accesos a *Ventas & POS* (`ShoppingCart`) y *Clientes* (`UserCheck`).
- [x] **TASK-412:** Controlador centralizado `CompanyWorkspaceController` con extracción de métricas operativas en vivo y fallback de seguridad.
- [x] **TASK-413:** Bloque `finally` con `$this->tenantConnectionManager->disconnect()` para asegurar la purga inmediata de conexiones en el workspace.
- [x] **TASK-414:** Vista principal `resources/js/pages/company/workspace.tsx` con 4 KPIs, hub de accesos directos y paneles de alertas y ventas.
- [x] **TASK-415:** Pruebas automatizadas en Pest en `SalesOrderTest.php` y `CompanyWorkspaceTest.php` aprobadas con 0 fallos.
- [x] **TASK-416:** Verificación integral con PHPStan (Nivel 7), Biome, Pint, TypeScript y compilación de producción con Vite Plus.

