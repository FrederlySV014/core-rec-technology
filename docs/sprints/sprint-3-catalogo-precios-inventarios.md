# Sprint 3: Gestión Comercial — Catálogo Multirubro, Motor de Precios SUNAT y Control de Almacenes con Kardex

## 1. Objetivo del Sprint

Desarrollar y desplegar en la base de datos PostgreSQL aislada de cada empresa cliente (`rec_tenant_{id}`) las capacidades operativas comerciales fundamentales para soportar cualquier giro de negocio: estructurar categorías jerárquicas multiescala y marcas, configurar un motor económico de listas de precios con escalas por volumen y régimen fiscal SUNAT (18% IGV), gestionar galerías multimedia con particionamiento seguro por tenant, habilitar presentaciones alternativas de empaque y atributos dinámicos JSONB indexados con GIN, e implementar la infraestructura física de almacenes con control de existencias, valuación a costo y bitácora inmutable de Kardex con bloqueo pesimista contra saldos negativos.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID       | Título                                          | Estructura (Como / Quiero / Para)                                                                                                                                                                                                                                                                                | Criterios de Aceptación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Dependencias (ID de historias de las que depende) |
| :------- | :---------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------ |
| **HU20** | Estructurar categorías jerárquicas              | **Como** Administrador Comercial de la Empresa<br/>**Quiero** crear árboles de categorías y subcategorías con profundidad multinivel<br/>**Para** clasificar ordenadamente el catálogo de productos adaptándolo al giro específico del negocio.                                                                  | 1. Permite asignar una categoría padre opcional mediante autorreferencia en base de datos (`parent_id`).<br/>2. Calcula recursivamente la ruta de navegación completa (`full_path`, ej. `"Tecnología > Cómputo > Laptops"`).<br/>3. Impide la eliminación de una categoría si posee subcategorías hijas o productos asignados.<br/>4. Permite definir el orden numérico de despliegue (`sort_order`).                                                                                                                                                                                                   | HU07                                              |
| **HU21** | Gestionar marcas comerciales                    | **Como** Administrador Comercial de la Empresa<br/>**Quiero** registrar y mantener el directorio de marcas comerciales de mis productos<br/>**Para** enriquecer las búsquedas y filtrar la oferta comercial según los fabricantes o proveedores.                                                                 | 1. Valida la unicidad del nombre y del slug de la marca en la base de datos aislada de la empresa.<br/>2. Asocia la marca al producto mediante clave foránea con borrado restrictivo (`ON DELETE RESTRICT`).<br/>3. Permite activar o desactivar marcas de forma idempotente (`PATCH /catalog/brands/{brand}/status`).<br/>4. Muestra en el catálogo el conteo de productos asociados a cada marca.                                                                                                                                                                                                     | HU07                                              |
| **HU22** | Configurar listas de precios comerciales        | **Como** Gestor de Precios de la Empresa<br/>**Quiero** definir múltiples listas de precios (Mayorista, Minorista, Promocional) con soporte de moneda (PEN / USD)<br/>**Para** aplicar políticas de precios diferenciadas según el segmento de clientes o canal de venta.                                        | 1. Permite crear listas con código único, nombre, moneda y designación de lista predeterminada.<br/>2. Garantiza que solo una lista de precios esté marcada como predeterminada (`is_default`) a la vez.<br/>3. Permite activar o suspender listas sin alterar el historial de comprobantes pasados.<br/>4. Impide la eliminación de listas que contengan precios vinculados a productos activos.                                                                                                                                                                                                       | HU07                                              |
| **HU23** | Definir escalas de precios por volumen          | **Como** Gerente de Ventas de la Empresa<br/>**Quiero** registrar tramos de precios decrecientes según la cantidad mínima adquirida<br/>**Para** incentivar y premiar automáticamente las compras al por mayor de mis clientes.                                                                                  | 1. Registra tramos escalonados en `product_prices` especificando precio unitario y cantidad mínima (`min_quantity`).<br/>2. El método de dominio `getEffectivePrice()` selecciona automáticamente el tramo aplicable según el volumen solicitado.<br/>3. Valida que no existan tramos duplicados con la misma cantidad mínima para un mismo producto y lista.<br/>4. Se sincroniza atómicamente al guardar o actualizar la ficha del producto.                                                                                                                                                          | HU07, HU22                                        |
| **HU24** | Asignar régimen fiscal SUNAT a productos        | **Como** Contador / Administrador de la Empresa<br/>**Quiero** tipificar los productos como Gravados con IGV (18%), Exonerados o Inafectos y clasificarlos como bienes o servicios<br/>**Para** cumplir con la normativa tributaria peruana y preparar el sistema para facturación electrónica.                  | 1. Asigna la clasificación tributaria oficial SUNAT (`TaxClassification`) con códigos UBL correspondientes.<br/>2. Diferencia explícitamente entre bienes físicos inventariables (`standard`) y servicios intangibles (`service`).<br/>3. El algoritmo `calculateTaxBreakdown()` desglosa con exactitud matemática el subtotal (base imponible) y el IGV.<br/>4. Respeta el indicador `is_tax_included` calculando el impuesto tanto si el precio lo incluye como si se agrega al final.                                                                                                                | HU07                                              |
| **HU25** | Administrar galería multimedia de productos     | **Como** Administrador Comercial de la Empresa<br/>**Quiero** cargar fotografías de productos, seleccionar una portada principal y ordenarlas<br/>**Para** brindar a los vendedores y clientes una visualización clara y atractiva del producto.                                                                 | 1. Almacena las imágenes en una ruta de disco particionada estrictamente por empresa (`companies/{id}/products/{product_id}/`).<br/>2. La acción `markAsPrimary()` designa atómicamente una sola imagen como portada principal.<br/>3. Elimina físicamente los archivos del disco al borrar la imagen o el producto, evitando basura huérfana.<br/>4. Valida tipos MIME permitidos (JPEG, PNG, WEBP) y tamaño máximo de archivo.                                                                                                                                                                        | HU07                                              |
| **HU26** | Registrar presentaciones de empaque y atributos | **Como** Administrador Comercial de la Empresa<br/>**Quiero** configurar presentaciones alternativas de empaque (Caja x 24, Blister x 10) y atributos dinámicos en formato JSONB<br/>**Para** vender productos en empaques múltiples y detallar especificaciones técnicas variables (tallas, voltajes, sabores). | 1. Registra presentaciones con factor de conversión a la unidad base, precio unitario y código de barras propio.<br/>2. Almacena características variables en la columna `attributes` (`jsonb`) indexada con un índice PostgreSQL `GIN`.<br/>3. Permite búsquedas rápidas por pares clave-valor dentro de la estructura JSON sin alterar el esquema físico de la tabla.<br/>4. Refleja las presentaciones disponibles en la tabla de productos y selectores comerciales.                                                                                                                                | HU07, HU25                                        |
| **HU27** | Controlar existencias en almacén y Kardex       | **Como** Jefe de Almacén e Inventarios<br/>**Quiero** gestionar múltiples almacenes, registrar ajustes de existencias y auditar el historial de movimientos de Kardex<br/>**Para** mantener el saldo real de inventario, prevenir mermas y conocer la valuación económica de existencias a costo.                | 1. Permite registrar sedes físicas/virtuales (`warehouses`) con código único y designación de sede predeterminada.<br/>2. El servicio `InventoryStockService` aplica bloqueo pesimista de fila (`lockForUpdate()`) para evitar condiciones de carrera.<br/>3. Impide que cualquier operación o ajuste resulte en saldo de existencias negativo.<br/>4. Registra cada transacción en la tabla inmutable `stock_movements` (Kardex) con balance previo, cantidad y balance final.<br/>5. Consolida la métrica de inventario valorizado a costo $\sum(\text{stock actual} \times \text{precio de costo})$. | HU07, HU24                                        |

---

## 2. Tablero KANBAN (Estado Inicial — Pendientes)

Al iniciar el Sprint 3, las tareas técnicas se distribuyeron en el backlog de la siguiente manera:

- [ ] **TASK-301:** Diseñar e implementar migración tenant para la tabla `brands` y columnas `brand_id`, `parent_id` y `sort_order`.
- [ ] **TASK-302:** Otorgar privilegios DML y secuencias sobre `brands` en `TenantProvisioningService.php`.
- [ ] **TASK-303:** Implementar modelo `Brand` y relaciones jerárquicas recursivas en modelo `Category` con atributo `full_path`.
- [ ] **TASK-304:** Desarrollar `BrandController` y actualizar `CategoryController` con protección contra eliminación de dependientes.
- [ ] **TASK-305:** Diseñar migración tenant para tablas `price_lists` y `product_prices`, y columnas tributarias en `products`.
- [ ] **TASK-306:** Crear migración central para permiso `inventory.prices.manage` y otorgar permisos en plantillas maestras.
- [ ] **TASK-307:** Crear enums de dominio `ItemType` y `TaxClassification` con códigos oficiales SUNAT y UBL.
- [ ] **TASK-308:** Implementar métodos `getEffectivePrice()` y `calculateTaxBreakdown()` en el modelo `Product`.
- [ ] **TASK-309:** Desarrollar `PriceListController` y actualizar `ProductController` para sincronización atómica de precios.
- [ ] **TASK-310:** Diseñar migración tenant para `product_images`, `product_presentations` y columna `attributes` JSONB con índice GIN.
- [ ] **TASK-311:** Implementar servicio multimedia `ProductMediaService` con particionamiento de disco por tenant y limpieza física.
- [ ] **TASK-312:** Desarrollar `ProductImageController` y `ProductPresentationController` con endpoints de mantenimiento.
- [ ] **TASK-313:** Diseñar migración tenant para `warehouses`, `product_stocks` y `stock_movements` (Kardex inmutable).
- [ ] **TASK-314:** Crear migración central para permisos de inventario (`inventory.stock.view`, `inventory.stock.adjust`, `inventory.warehouses.manage`).
- [ ] **TASK-315:** Implementar servicio transaccional `InventoryStockService` con row locks (`lockForUpdate()`) y validación anti-negativos.
- [ ] **TASK-316:** Desarrollar controladores `WarehouseController` e `InventoryStockController`.
- [ ] **TASK-317:** Construir interfaz React `/app/{company:slug}/inventory` con pestañas de stock, Kardex y almacenes.
- [ ] **TASK-318:** Actualizar interfaz `/app/{company:slug}/catalog` integrando pestañas de marcas y listas de precios, modal multimedia y escalas.
- [ ] **TASK-319:** Construir y verificar suites de pruebas automatizadas en Pest (`ProductCatalogTest.php` e `InventoryStockTest.php`).

---

## 3. Incremento del Sprint (Entregables de Software)

### 3.1 Capa de Base de Datos Comercial (PostgreSQL Tenant)

- **Migraciones Comerciales Dinámicas:**
    - `2026_11_01_000005_create_brands_table_and_enhance_categories_and_products.php`: Marcas y jerarquía recursiva.
    - `2026_11_01_000006_create_price_lists_and_product_prices_tables.php`: Listas de precios, escalas y régimen fiscal.
    - `2026_11_01_000007_create_product_images_presentations_and_attributes.php`: Galería, empaques y columna JSONB con índice invertido GIN.
    - `2026_11_01_000008_create_warehouses_and_inventory_stock_tables.php`: Almacenes, saldos y Kardex permanente.
- **Aprovisionamiento y DAC:** Actualización de `TenantProvisioningService` otorgando privilegios DML automáticos sobre las nuevas tablas comerciales a `rec_app_{id}`.

### 3.2 Modelos y Lógica de Negocio Transaccional

- **Modelos Tenant:** [`Brand.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Models/Brand.php), [`Category.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Models/Category.php), [`PriceList.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Models/PriceList.php), [`ProductPrice.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Models/ProductPrice.php), [`ProductImage.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Models/ProductImage.php), [`ProductPresentation.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Models/ProductPresentation.php), [`Warehouse.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Models/Warehouse.php), [`ProductStock.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Models/ProductStock.php) y [`StockMovement.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Models/StockMovement.php).
- **Servicio Multimedia:** [`ProductMediaService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Services/ProductMediaService.php) con manejo de portadas y eliminación física en disco.
- **Servicio de Inventario:** [`InventoryStockService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Inventory/Services/InventoryStockService.php) con control de concurrencia mediante `lockForUpdate()` y prevención matemática de stock negativo.

### 3.3 Vistas de Usuario en React / Inertia v3

- [`resources/js/pages/company/catalog/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/catalog/index.tsx): Catálogo completo con 5 pestañas interactivas, árbol de categorías con sangría visual, directorio de marcas, listas de precios, subida de imágenes, miniaturas de portada y editor de escalas por volumen y atributos dinámicos.
- [`resources/js/pages/company/inventory/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/inventory/index.tsx): Panel de inventario con 4 tarjetas de KPIs (unidades totales, inventario valorado a costo en Soles, alertas de stock bajo y sedes activas), tabla de existencias por almacén, historial de Kardex auditable y modal de ajustes.

### 3.4 Métricas de Verificación y Calidad

- **Pruebas Automatizadas (Pest):** 36 pruebas aprobadas con 269 aserciones (100% pasando en bases aisladas de PostgreSQL) en `ProductCatalogTest.php` e `InventoryStockTest.php`.
- **Análisis Estático (PHPStan Nivel 7):** 0 errores.
- **Formateador y Linter (Biome):** 0 advertencias, 0 errores en todos los archivos del módulo.
- **Compilación de Producción (Vite Plus):** Bundle optimizado generado exitosamente.

---

## 4. Tablero KANBAN (Estado Final — Terminados)

Al concluir el Sprint 3, la totalidad de las tareas técnicas fueron verificadas y pasaron a estado "TERMINADO":

- [x] **TASK-301:** Migración tenant para tabla `brands` y columnas de jerarquía en `categories` y `products`.
- [x] **TASK-302:** Privilegios DML y secuencias sobre `brands` en `TenantProvisioningService.php`.
- [x] **TASK-303:** Modelo `Brand` y relaciones jerárquicas recursivas en modelo `Category` con atributo `full_path`.
- [x] **TASK-304:** `BrandController` y `CategoryController` con protección contra eliminación de categorías y marcas con dependientes.
- [x] **TASK-305:** Migración tenant para tablas `price_lists` y `product_prices`, y columnas tributarias en `products`.
- [x] **TASK-306:** Migración central para permiso `inventory.prices.manage` en plantillas maestras de roles.
- [x] **TASK-307:** Enums `ItemType` y `TaxClassification` con códigos oficiales SUNAT y UBL.
- [x] **TASK-308:** Métodos `getEffectivePrice()` y `calculateTaxBreakdown()` en el modelo `Product`.
- [x] **TASK-309:** `PriceListController` y `ProductController` para sincronización atómica de precios y escalas.
- [x] **TASK-310:** Migración tenant para `product_images`, `product_presentations` y columna `attributes` JSONB con índice GIN.
- [x] **TASK-311:** Servicio multimedia `ProductMediaService` con particionamiento de disco por tenant y limpieza de archivos.
- [x] **TASK-312:** `ProductImageController` y `ProductPresentationController` con endpoints de mantenimiento.
- [x] **TASK-313:** Migración tenant para `warehouses`, `product_stocks` y `stock_movements` (Kardex inmutable).
- [x] **TASK-314:** Migración central para permisos de inventario (`inventory.stock.view`, `inventory.stock.adjust`, `inventory.warehouses.manage`).
- [x] **TASK-315:** Servicio transaccional `InventoryStockService` con row locks (`lockForUpdate()`) y validación anti-negativos.
- [x] **TASK-316:** Controladores `WarehouseController` e `InventoryStockController`.
- [x] **TASK-317:** Interfaz React `/app/{company:slug}/inventory` con pestañas de stock, Kardex y sedes.
- [x] **TASK-318:** Interfaz `/app/{company:slug}/catalog` enriquecida con marcas, listas de precios, portadas, escalas y atributos.
- [x] **TASK-319:** Pruebas automatizadas en Pest aprobadas al 100% con 0 fallos.
