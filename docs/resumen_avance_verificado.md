# Resumen de Avance Verificado del Software

**Fecha de Revisión:** 22 de Noviembre de 2026 (Zona Horaria Local: UTC-5)  
**Proyecto:** Sistema Web de Gestión Comercial Multiempresa (Rec Technology)  
**Entorno de Comprobación:** Monolito modular con base central y bases comerciales independientes en PostgreSQL 16.

---

## 1. Componentes y Funcionalidades Implementadas

### A. Administración Central e Identidad Global (IAM)

- **Identidad Centralizada:** Modelo `User` único por persona; las participaciones en empresas se modelan mediante membresías independientes (`CompanyMembership`) sin duplicar cuentas.
- **Autenticación (Laravel Fortify):** Inicio y cierre de sesión, confirmación de contraseña, verificación de correo electrónico vía enlaces firmados, revocación remota de sesiones concurrentes y autenticación de dos factores (2FA) mediante TOTP y códigos de recuperación monouso.
- **Autorización Segregada:**
    - Roles de plataforma (`PlatformRole`): Gestión operativa de la administración central (`/platform/*`).
    - Roles empresariales (`CompanyRole`): Aislados estrictamente por `company_id`.
    - Claves foráneas compuestas en PostgreSQL (`membership_roles`) que impiden a nivel de motor asignar roles de una empresa a miembros de otra.
- **Titularidad de Cuenta (`is_owner`):** Transferencia atómica de titularidad de la empresa en la plataforma mediante solicitud monouso con vigencia de 48 horas, reautenticación con contraseña y confirmación 2FA.
- **Licenciamiento:** Control de vigencia temporal, intervalos semiabiertos, suspensión administrativa y periodo de gracia que conmuta el acceso comercial a solo lectura (`isReadOnly = true`), bloqueando mutaciones (HTTP 403).

### B. Aprovisionamiento Automatizado de Bases Comerciales (`TenantProvisioningService`)

- **Aislamiento por Base de Datos:** Creación de una base de datos PostgreSQL física e independiente por cada empresa (`rec_tenant_{company_id}`).
- **Segregación de Credenciales:** Generación de dos usuarios técnicos en PostgreSQL:
    - `rec_mig_{id}`: Privilegios de esquema (DDL) para migraciones.
    - `rec_app_{id}`: Privilegios estrictos de manipulación de datos (DML) para la aplicación.
- **Cifrado en Reposo:** Credenciales protegidas mediante `TenantCredentialEncrypter` y el cast `EncryptedTenantCredential`.
- **Seguridad y Control de Acceso (DAC):** `REVOKE CONNECT ON DATABASE FROM PUBLIC`, inyección de la tabla técnica `tenant_identity` con bloqueo contra borrado y exclusión mutua mediante advisory lock de PostgreSQL.
- **Comando Operativo:** `php artisan tenant:provision {slug} [--retry] [--force]`.

### C. Conexión Dinámica y Contexto por Solicitud (`TenantConnectionManager`)

- **Resolución por Ruta:** Prefijo `/app/{company:slug}` procesado por los middlewares `ResolveCompanyContext` y `EstablishTenantConnection` (`TerminableMiddleware`).
- **Conexión No Privilegiada:** Apertura dinámica de la conexión `'tenant'` utilizando exclusivamente el usuario DML (`rec_app_{id}`).
- **Verificación de Identidad Física:** Comprobación obligatoria de `tenant_identity` en PostgreSQL antes de habilitar operaciones.
- **Limpieza de Conexión:** Desconexión, purga de Laravel y blanqueo de credenciales en memoria tanto en bloques `finally` como en el método `terminate()`.
- **Protección Cruzada de Modelos:** `TenantModel` y `TenantBuilder` rastrean inmutablemente el `$boundCompanyId` y arrojan `TenantContextException` ante cualquier intento de ejecutar consultas o mutaciones fuera del tenant de origen.

### D. Catálogo Básico de Productos (Sistema de Gestión Comercial)

- **Entidades Comerciales:** Categorías (`categories`), unidades de medida internas (`units_of_measure`, código normalizado en mayúsculas, control de decimales) y productos simples (`products`, SKU único por empresa, nombre, descripción y código de barras opcional con índice parcial único).
- **Migraciones Comerciales:** Migraciones dinámicas aplicadas mediante `php artisan tenant:migrate {company}` con usuario DDL `rec_mig_{id}`, preservando registros existentes y asegurando privilegios mínimos DML para la aplicación.
- **Permisos Explícitos:** Separación estricta entre `inventory.products.view`, `inventory.products.manage`, `inventory.categories.manage` e `inventory.units.manage`.
- **Interfaz SPA (Inertia v3 / React 19):** Pantalla en `/app/{company:slug}/catalog` con pestañas dinámicas, modales accesibles de creación/edición, filtros reactivos por texto y estado, advertencia contextual explicativa al conservar categorías inactivas históricas y visualización restringida en modo solo lectura para perfiles de auditoría.

### E. Gobernanza Central de Empresas y Aprovisionamiento en UI (Fase 8)

- **Gestión de Empresas (`PlatformCompanyService` y `PlatformCompanyController`):** Alta, edición y cambio de estado administrativo (`active`, `suspended`, `cancelled`, `pending`) en `/platform/companies` con auditoría completa en `CentralAuditLog`.
- **Materialización Automática de Plantillas de Roles:** Al registrar una empresa nueva se clonan automáticamente las plantillas de `role_templates` (`company_owner`, `company_admin`, `sales_cashier`, `warehouse_keeper`) hacia `company_roles` y se asigna opcionalmente la membresía titular (`is_owner = true`).
- **Operación de Infraestructura PostgreSQL desde el Navegador:** Panel interactivo en `/platform/companies` para aprovisionar bases comerciales, reintentar con opción `--force`, ejecutar migraciones comerciales incrementales (`POST /platform/companies/{company}/provision/migrate`) e inspeccionar el historial de `ProvisioningLog`.

### F. Gestión Central de Licencias, Renovaciones y Catálogo de Módulos (Fase 9)

- **Ciclo de Vida de Contratos (`PlatformLicenseService` y `PlatformLicenseController`):** Emisión, renovación sin solapamiento (truncamiento automático del periodo de gracia previo con `adjustPreviousGracePeriodForRenewal`), edición con recálculo automático de `effective_ends_at` y cambio de estado administrativo en `/platform/licenses`.
- **Validación del Grafo de Dependencias de Módulos (`validateModuleDependencies`):** Garantiza que toda licencia incluya los módulos `is_core` activos (`core_commercial`) y cumpla las dependencias declaradas en `module_dependencies` tanto en backend como en cascada interactiva en el frontend.
- **Gobierno del Catálogo Maestro de Módulos:** Activación/desactivación global de módulos comerciales (`PATCH /platform/modules/{module}/status`) protegiendo módulos núcleo y módulos con dependientes activos.

### G. Bitácora de Auditoría Central y Navegación Contextual (Fase 10)

- **Bitácora de Auditoría Central (`/platform/audit`):** Consulta paginada de `central_audit_logs` con filtros por categoría (`platform.*`, `tenant.*`, `company.*`, `auth.*`), empresa (`company_id`) y texto libre, más modal de inspección forense (`old_values` vs `new_values`, actor, empresa e IP).
- **Navegación Contextual (`HandleInertiaRequests` y `AppSidebar`):** Compartición perezosa de `auth.platform` y `auth.currentCompany` que renderiza dinámicamente en el menú lateral las secciones del Core Administrativo Central y del Espacio Comercial Activo según los permisos y módulos vigentes.

### H. Modelo Económico del Core Administrativo, Planes Tarifarios y Cobranza B2B (Fase 11)

- **Catálogo de Planes de Suscripción (`SubscriptionPlan` y `subscription_plan_modules`):** Plantillas comerciales con ciclo de cobro (`monthly`, `annual`, `one_time`, `custom`), precio base, moneda (`PEN` / `USD`), cupos sugeridos de asientos y sucursales, días de gracia y módulos preconfigurados con validación automática de dependencias.
- **Valorización de Contratos e Ingresos Recurrentes (`License`):** Campos económicos (`subscription_plan_id`, `billing_cycle`, `currency_code`, `price`, `discount_amount`) y métodos `netPrice()` y `mrrEquivalent()` para consolidar ingresos mensuales recurrentes, proyección anual y promedio mensual por empresa en tiempo real.
- **Libro Mayor de Cobranza B2B (`PlatformInvoice` y `PlatformBillingService`):** Emisión automática (al emitir o renovar licencias) o manual de órdenes de cobro / facturas B2B con desglose de subtotal e IGV (18%), registro de pagos (`transfer`, `card`, `yape_plin`, `cash`, `other`), control de cartera vencida (`overdue`) y anulación auditada en `/platform/billing`.

### I. Panel de Control del Core Administrativo y Centro de Acción Proactivo en `/dashboard` (Fase 12)

- **Controlador Ejecutivo Central (`PlatformDashboardController`):** Consolida en `/dashboard` las métricas económicas (ingreso mensual recurrente, proyección anual, promedio por empresa, recaudación y morosidad), salud operativa de empresas y contratos, estado de aprovisionamiento de las bases PostgreSQL (`Ready`, `Pending`, `Failed`), adopción comercial porcentual de los 7 módulos del Sistema de Gestión Comercial y un Centro de Acción Inmediata (alertas de contratos en gracia, vencimientos en ≤ 30 días, facturas vencidas y bases pendientes), manteniendo el aislamiento estricto sobre la conexión `central`.
- **Vista Adaptativa (`resources/js/pages/dashboard.tsx` y `AppSidebar`):** Los operadores puros del Core visualizan directamente el Centro de Mando del Core Administrativo (eliminando la pantalla vacía _"Sin empresas disponibles"_), los usuarios híbridos cuentan con un conmutador por pestañas (_Core Administrativo_ vs _Mis Empresas Comerciales_), y el menú lateral muestra contextualmente _"Panel de Control Core"_.

### J. Vista 360° de Empresa Cliente, Resumen Económico y Tamaño Físico PostgreSQL en `/platform/companies` (Fase 13)

- **Resumen Económico B2B por Empresa (`billing`):** Expone en `/platform/companies` la mensualidad activa, el total histórico cobrado (`ltv_paid`), el saldo por cobrar (`pending_balance`), la deuda vencida (`overdue_balance`) y las últimas 5 órdenes de cobro B2B de cada empresa.
- **Métrica Física de Disco en PostgreSQL (`resolveDatabaseSizes`):** Consulta en lote sobre `pg_database` mediante `pg_database_size(datname)` y `pg_size_pretty(pg_database_size(datname))`, reportando en cada tarjeta y modal de infraestructura el consumo real en disco de cada tenant comercial (`database_size_bytes` y `database_size_pretty`).
- **Modal Interactivo "Expediente 360° de Empresa Cliente":** Unifica en una sola vista la salud financiera B2B, el contrato vigente con cupos de asientos y módulos comerciales habilitados, y la identidad técnica de su base aislada PostgreSQL.

### K. Jerarquía de Categorías Multiescala y Catálogo de Marcas Comerciales (Fase 14)

- **Estructura Jerárquica Recursiva (`categories`):** Soporte para árboles de categorías y subcategorías de profundidad arbitraria mediante autorreferencia (`parent_id`) en PostgreSQL, cálculo automático de ruta completa (`full_path`), orden numérico (`sort_order`) y protección contra eliminación con descendientes o productos asignados.
- **Catálogo de Marcas (`brands`):** Directorio comercial con `name`, `slug` único por empresa, estado (`is_active`) y clave foránea `brand_id` en productos.
- **Interfaz SPA:** Selector jerárquico en cascada en formularios y pestaña dedicada de marcas en `/app/{company:slug}/catalog`.

### L. Motor de Listas de Precios, Escalas por Cantidad y Régimen Fiscal SUNAT (Fase 15)

- **Múltiples Listas de Precios (`price_lists`):** Segmentación comercial (Mayorista, Minorista, Promocional) con soporte multimoneda (`PEN` / `USD`), indicador de lista predeterminada (`is_default`) y activación/desactivación idempotente.
- **Escalas de Descuento por Volumen (`product_prices`):** Tramos escalonados basados en cantidad mínima (`min_quantity`), con resolución de precio unitario efectivo mediante `getEffectivePrice()`.
- **Régimen Fiscal SUNAT (`TaxClassification` e `ItemType`):** Clasificación tributaria oficial (Gravado 18% IGV, Exonerado, Inafecto), códigos SUNAT/UBL para comprobantes electrónicos y algoritmo `calculateTaxBreakdown()` con soporte para precios con IGV incluido o no.

### M. Galería de Imágenes, Presentaciones de Empaque y Atributos Dinámicos JSONB (Fase 16)

- **Galería Multimedia (`product_images` y `ProductMediaService`):** Particionamiento aislado por empresa en disco (`companies/{company_id}/products/{product_id}/`), designación atómica de fotografía principal (`is_primary`) y eliminación de archivos huérfanos.
- **Presentaciones Alternativas de Empaque (`product_presentations`):** Unidades múltiples de venta (Caja x 24, Blister x 10, Pack x 6) vinculadas a la unidad base con factor de conversión, código de barras propio y precio unitario alternativo.
- **Atributos Dinámicos Flexibles (`attributes` JSONB):** Columna estructurada en PostgreSQL indexada con índice invertido `GIN` (`idx_products_attributes`), habilitando especificaciones técnicas a medida para cualquier industria (electrónica, textil, alimentos, ferretería).

### N. Control Físico de Existencias por Almacén, Movimientos de Kardex y Valuación (Fase 17)

- **Directorio de Almacenes (`warehouses`):** Múltiples sedes físicas o virtuales por empresa con código único, nombre, dirección y sede predeterminada.
- **Saldos de Stock por Sede (`product_stocks`):** Control cuantitativo con stock mínimo de seguridad y detección de stock bajo (`isLowStock()`).
- **Kardex Inmutable (`stock_movements`):** Registro histórico auditable de compras, ventas, transferencias entre almacenes, ajustes manuales y mermas, con snapshots de balances previo y resultante.
- **Motor Transaccional Seguro (`InventoryStockService`):** Operaciones atómicas con bloqueo pesimista de fila (`lockForUpdate()`) para eliminar carreras de concurrencia y prevención estricta de saldos negativos.
- **Interfaz SPA:** Pantalla en `/app/{company:slug}/inventory` con 4 KPIs (total unidades, valuación monetaria a costo, alertas críticas y sedes), existencias por almacén, bitácora de Kardex y modal de ajustes.

### O. Directorio de Clientes Comerciales y Terminal POS de Ventas en Mostrador (Fase 18)

- **Directorio de Clientes (`customers`):** Registro de clientes naturales o jurídicos clasificados por documento de identidad (DNI, RUC, Carnet de Extranjería, Pasaporte), contacto, dirección y estado.
- **Terminal POS de Ventas (`sales_orders` y `sales_order_items`):** Venta en mostrador con correlativo secuencial (`V-000001`), selector de almacén de despacho, selector de lista de precios y selector de cliente (o _Clientes Varios_).
- **Canasta de Compras Reactiva:** Desglose en tiempo real de subtotal, IGV (18%) y total general, medios de pago (Efectivo, Tarjeta, Yape/Plin, Transferencia) y ticket térmico listo para impresión (`window.print()`).
- **Afectación Automática:** Cada venta descuenta de forma atómica el stock en el almacén de despacho mediante movimiento de Kardex tipo `Sale`.

### P. Centro de Mando Comercial y Métricas Operativas en Tiempo Real (Fase 19)

- **Controlador Operativo Centralizado (`CompanyWorkspaceController`):** Detección reactiva de aprovisionamiento de la base PostgreSQL de la empresa. Conexión bajo demanda y garantía de purga/desconexión en bloque `finally`, protegiendo el aislamiento de conexiones en solicitudes posteriores.
- **4 Tarjetas de Métricas Operativas:** Ventas del Día (S/), Facturación del Mes (S/), Inventario Valorado a costo real (S/) y Alertas de Stock Crítico.
- **Hub de Operaciones Rápidas:** Botones de acceso directo condicionados a la matriz de permisos del usuario (`can_create_sale`, `can_adjust_stock`, `can_manage_products`, `can_manage_customers`, `can_manage_members`).
- **Paneles Operativos:** Top 5 Alertas de Existencias Críticas (agotados o bajo stock mínimo) y Top 5 Ventas Recientes en Mostrador.
- **Tolerancia a Estados No Aprovisionados:** Renderizado seguro y limpio sin excepciones para empresas pendientes de despliegue de base de datos.

### Q. Inventario Avanzado: Devoluciones, Conteos Físicos, Alertas y Consistencia de Kardex (Fase 20)

- **Devoluciones y Transferencias (`InventoryStockService`):** Soporte para devoluciones de cliente (`return_in` / `customer_return`), devoluciones a proveedor (`return_out` / `supplier_return`) y endpoint HTTP de transferencia entre almacenes (`POST /inventory/transfer`).
- **Conteos Físicos y Conciliación (`InventoryCountService`):** Tablas `inventory_counts` e `inventory_count_items` con correlativo `CF-000001`, registro de conteo real, cierre transaccional con recálculo contra stock en vivo y generación automática de movimientos `count_in`/`count_out` en el Kardex.
- **Alertas Multinivel y Umbrales:** Configuración de `min_quantity` y `max_quantity` (`POST /inventory/thresholds`) y clasificación automática en `out_of_stock`, `low_stock` y `over_stock`.
- **Auditoría Matemática del Kardex (`verifyConsistency`):** Endpoint `GET /inventory/consistency` y filtros por almacén/tipo/fecha en `GET /inventory/kardex/{product}` que comprueban la cadena cronológica de `stock_movements` y su cuadre exacto contra `product_stocks`.

### R. Compras y Proveedores: Cotizaciones, Órdenes de Compra y Recepción de Mercadería (Fase 21)

- **Proveedores (`suppliers`):** Directorio aislado por empresa con índice parcial único por documento, contacto y días de crédito.
- **Cotizaciones y Órdenes de Compra (`PurchaseQuoteService`, `PurchaseOrderService`):** Correlativos `COTC-XXXXXX` y `OC-XXXXXX`, liquidación tributaria (18% IGV), conversión a OC y flujo de aprobación/anulación sin alterar el inventario.
- **Recepciones Parciales/Totales (`PurchaseReceiptService`):** Correlativo `REC-XXXXXX` con validación estricta de cantidades pendientes e ingreso atómico al Kardex (`StockMovementType::Purchase`, `reference_type = purchase_receipt`) únicamente por las cantidades efectivamente recibidas.
- **Interfaz SPA:** Pantalla `/app/{company:slug}/purchases` con 4 pestañas (Órdenes, Cotizaciones, Recepciones y Proveedores) y acceso contextual en `AppSidebar`.

### S. Ciclo Completo de Ventas: Cotizaciones, Pedidos, Descuentos y Reglas de Stock (Fase 22)

- **Cotizaciones de Venta (`SalesQuoteService`):** Tablas `sales_quotes` y `sales_quote_items` (`COTV-XXXXXX`) con vigencia y conversión a pedido en borrador o venta directa sin afectar stock.
- **Descuentos e Impuestos (`SalesCalculationService`):** Descuentos por línea (`discount_percent` / `discount_amount`) y globales (`percentage` / `fixed`) prorrateados con exactitud tributaria sobre ítems gravados (18% IGV), exonerados e inafectos.
- **Ciclo de Vida y Reversión de Stock (`SalesOrderService`):** Pedidos en `draft` (sin rebaja), confirmación (`confirmed`, rebaja atómica), completado (`completed`, sin rebaja duplicada) y anulación (`sales.orders.cancel`) con reversión automática al Kardex (`StockMovementType::ReturnIn`).

### T. Notas de Venta, Formalización y Motor de Emisión Electrónica Extensible (Fase 23)

- **Notas de Venta (`SalesNoteService`):** Emisión `NV-XXXXXX` con rebaja atómica de stock, anulación con reversión al Kardex y formalización hacia Boleta/Factura electrónica sin duplicar rebajas de stock.
- **Arquitectura Extensible `SunatBilling`:** Contrato `ElectronicBillingProviderInterface` con implementación `SunatDirectProvider` (UBL 2.1 vía `Ubl21XmlBuilder`, hash SHA-256 y SOAP SUNAT Beta/Producción) y `PseOseRestProvider` (API REST configurable por empresa), credenciales cifradas en reposo (`encrypted`), series con `lockForUpdate()` y conservación aislada de XML/CDR en `companies/{company_id}/billing/...`.
- **Interfaz SPA:** Pantalla `/app/{company:slug}/billing` (Comprobantes, Notas de Venta, Series y Configuración de Emisor) y enlace en `AppSidebar`.

### U. Consulta de Estados/CDR, Reintentos y Documentos de Corrección SUNAT (Fase 24)

- **Resiliencia y Conservación (`ElectronicBillingService`):** Consulta de estado/CDR (`POST /billing/documents/{document}/query-status`), reintento controlado de documentos fallidos/pendientes (`POST /billing/documents/{document}/retry`, `attempts_count`) y descarga de CDR (`GET /billing/documents/{document}/cdr`).
- **Documentos de Corrección:** Emisión de **Nota de Crédito (`07`, `FC01`/`BC01`)** con reingreso atómico opcional al Kardex (`StockMovementType::ReturnIn`), **Nota de Débito (`08`, `FD01`/`BD01`)** y **Comunicación de Baja** (`RA-YYYYMMDD-XXXXX`, estado `voided`) protegidos por `billing.invoices.cancel` / `billing.invoices.issue`.

### V. API REST de Integración Tienda Virtual (`storefront_api`) e Integración Transversal IAM (Fase 25)

- **Credenciales y Aislamiento (`AuthenticateStorefrontApiKey`):** Llaves API por empresa con hash SHA-256 (`central.storefront_api_keys`), validación de licencia `storefront_api` y modo solo lectura en periodo de gracia, conexión tenant aislada y desconexión garantizada en `terminate()`.
- **Endpoints REST (`/api/v1/storefront/*`):** Catálogo con precios efectivos, consulta rápida de stock, recepción idempotente de pedidos online (`external_reference` único) con upsert de cliente y descuento atómico de stock, y consulta de estado con comprobante electrónico.
- **Sincronización IAM (`RoleTemplateSyncService`):** Comando `php artisan iam:sync-role-templates` para propagación idempotente de permisos hacia empresas existentes y panel interno `/app/{company:slug}/integrations/storefront`.

### W. Pruebas Integrales Multirrol y Respaldo/Restauración PostgreSQL (Fase 26 — Cierre)

- **Respaldo y Restauración (`DatabaseBackupService`):** Comandos `php artisan db:backup-system` y `php artisan db:restore-tenant` con manifiesto JSON y checksum SHA-256, validación anti-cruce de empresa en restauración y re-aplicación automática de privilegios DML mínimos (`rec_app_{id}`).
- **Validación Integral (`EndToEndMultiRoleValidationTest.php`):** Pruebas de los 4 roles (`company_owner`, `company_admin`, `warehouse_keeper`, `sales_cashier`), aislamiento entre empresas A y B, flujos completos de inventario/compras/ventas/facturación, recuperación de errores HTTP 503 e integridad de respaldos.

---

## 2. Tecnologías y Versiones Verificadas

- **Lenguaje y Entorno:** PHP 8.5 (Runtime real) / Laravel Framework 13.35.0 (composer.json: `^13.17`).
- **Autenticación:** Laravel Fortify 1.41.0.
- **Adaptadores SPA:** Inertia Laravel 3.5.1 / Inertia React 3.8.0 / Inertia Vite 3.8.0.
- **Ruteo Tipado:** Laravel Wayfinder 0.1.21 (`@laravel/vite-plugin-wayfinder` 0.1.10).
- **Frontend:** React 19.3.0 / React DOM 19.3.0 / TypeScript 5.9.3 / TailwindCSS 4.3.3 / Vite 8.3.3 (Vite Plus 0.3.0).
- **Motor de Base de Datos:** PostgreSQL 16 (puerto 5434 en entorno de desarrollo).
- **Herramientas de Análisis y Calidad:**
    - Pest PHP 5.3.1 (`pestphp/pest-plugin-laravel` 5.0.1).
    - Larastan / PHPStan 3.13.0 (**Nivel 7** configurado en `phpstan.neon`, 0 errores).
    - Laravel Pint 1.32.1 (código 0).
    - Formateador / Linter Frontend: Vite Plus (`vp check`, 80 archivos analizados, 0 errores).

---

## 3. Evidencias Principales

### A. Pruebas Automatizadas Verificadas

1. **Suite de Catálogo y Conexión Multiempresa:**  
   `vendor/bin/pest tests/Feature/Tenant/ProductCatalogTest.php`  
   _Fecha de Ejecución:_ 17/10/2026 ~04:36 UTC / ~23:36 local.  
   _Resultado:_ **18 pruebas aprobadas, 107 aserciones, 0 fallos** (duración: 44.1s).  
   _Acredita:_ Mismo SKU permitido en empresas A y B sin colisión, mismos IDs en bases separadas, secuencia $A \rightarrow B \rightarrow A$ aislada, protección de modelos con `TenantBuilder`, y `tenant:migrate` con mínimo privilegio DML/DDL.
2. **Suite de Integridad Central y Claves Compuestas:**  
   `vendor/bin/pest tests/Feature/Central/CentralSchemaIntegrityTest.php`  
   _Fecha de Ejecución:_ 17/10/2026 10:06 local.  
   _Resultado:_ **3 pruebas aprobadas, 3 aserciones, 0 fallos** (duración: 6.5s).  
   _Acredita:_ Clave foránea compuesta en `membership_roles` y unicidad fiscal en `companies`.
3. **Suite de Seguridad de Cuentas y Sesiones:**  
   `vendor/bin/pest tests/Feature/Central/PersonalAccountSecurityTest.php`  
   _Fecha de Ejecución:_ 17/10/2026 10:07 local.  
   _Resultado:_ **5 pruebas aprobadas, 41 aserciones, 0 fallos** (duración: 6.6s).  
   _Acredita:_ Cambio de contraseña, confirmación de correo y revocación de sesiones concurrentes.
4. **Pruebas Históricas de Conexión (Fase 6):**  
   `tests/Feature/Tenant/TenantConnectionContextTest.php` (**14 pruebas, 76 aserciones, 0 fallos**).
5. **Pruebas Históricas de IAM Central:**  
   Suite inicial de autenticación y roles (**114 pruebas, 477 aserciones, 0 fallos** al 15/10/2026).
6. **Suite de Gestión de Empresas, Licencias, Personal y Auditoría del Core Administrativo (Fases 8, 9 y 10):**
    - `tests/Feature/Central/PlatformCompanyManagementTest.php` + `PlatformAuthorizationTest.php`: **13 pruebas aprobadas, 60 aserciones, 0 fallos**.
    - `tests/Feature/Central/PlatformLicenseManagementTest.php` + `LicensingResolutionTest.php`: **14 pruebas aprobadas, 74 aserciones, 0 fallos**.
    - `tests/Feature/Central/PlatformStaffManagementTest.php`: **8 pruebas aprobadas, 53 aserciones, 0 fallos** (30 pruebas y 164 aserciones combinadas en los controladores de `/platform/*`).
7. **Suite del Modelo Económico, Planes Tarifarios y Cobranza B2B del Core Administrativo (Fase 11):**
    - `tests/Feature/Central/PlatformBillingManagementTest.php`: **4 pruebas aprobadas, 47 aserciones, 0 fallos** (combinada con `PlatformLicenseManagementTest.php`: **12 pruebas, 107 aserciones, 0 fallos**).
8. **Suite del Panel de Control del Core Administrativo y Vista Central Adaptativa (Fase 12):**
    - `tests/Feature/Central/PlatformDashboardTest.php` + `CentralAuthTest.php`: **14 pruebas aprobadas, 105 aserciones, 0 fallos**.
9. **Suite de Vista 360° de Empresa, Resumen Económico y Tamaño Físico PostgreSQL (Fase 13):**
    - `tests/Feature/Central/PlatformCompanyManagementTest.php` + `PlatformBillingManagementTest.php` + `PlatformDashboardTest.php`: **11 pruebas aprobadas, 140 aserciones, 0 fallos**.
10. **Suite de Catálogo Comercial Integral, Jerarquía, Marcas, Listas de Precios, Atributos JSONB y Presentaciones (Fases 14, 15 y 16):**
    - `tests/Feature/Tenant/ProductCatalogTest.php`: **31 pruebas aprobadas, 230 aserciones, 0 fallos**.
11. **Suite de Almacenes, Existencias Físicas y Movimientos de Kardex (Fase 17):**
    - `tests/Feature/Tenant/InventoryStockTest.php`: **5 pruebas aprobadas, 39 aserciones, 0 fallos**.
12. **Suite de Clientes Comerciales y Ventas en Mostrador / POS (Fase 18):**
    - `tests/Feature/Tenant/SalesOrderTest.php`: **5 pruebas aprobadas, 41 aserciones, 0 fallos**.
13. **Suite del Centro de Mando Comercial y Aislamiento de Conexión (Fase 19):**
    - `tests/Feature/Tenant/CompanyWorkspaceTest.php` + `TenantConnectionContextTest.php`: **16 pruebas aprobadas, 124 aserciones, 0 fallos**.

---

### B. Consolidado Total de Pruebas Automatizadas Multiempresa (PostgreSQL)

- **Total de pruebas en bases comerciales (`tests/Feature/Tenant/`):** **57 pruebas aprobadas**, 430+ aserciones, 0 fallos.
- **Herramientas de Análisis Estático y Tipado:**
    - Larastan / PHPStan (**Nivel 7**): **0 errores**.
    - TypeScript (`tsc --noEmit`): **0 errores**.
    - Formateador / Linter Biome (`vp check`): **0 advertencias, 0 errores** en 76 archivos (94 archivos formateados).
    - Laravel Pint: Formato limpio (`pint --dirty --format agent`).
    - Vite Plus: Compilación de producción exitosa (`vp build`).

---

## 4. Limitaciones y Verificaciones Pendientes

1. **Códigos de Recuperación 2FA:** Los códigos de respaldo generados son de un solo uso (_burnable_); una vez empleados en pruebas con navegador quedan consumidos e invalidados en la base central.
2. **Propagación de Permisos en Empresas Existentes:** Las actualizaciones en las plantillas maestras (`role_templates`) aplican automáticamente a nuevas empresas creadas con posterioridad y pueden propagarse de forma idempotente a empresas existentes mediante `php artisan iam:sync-role-templates` sin sobrescribir permisos personalizados.
3. **Agrupamiento de Conexiones:** En el entorno actual, cada solicitud al espacio empresarial abre y cierra una conexión física a PostgreSQL. El agrupamiento de conexiones (_connection pooling_ con herramientas como PgBouncer) no ha sido configurado.
4. **Ejecución de Suites de Pruebas de Sprints 5–7 en Entorno de Testing:** Las 7 suites creadas para las Fases 20–26 (`InventoryAdvancedTest`, `PurchasesWorkflowTest`, `SalesCycleTest`, `SalesNotesAndBillingTest`, `ElectronicBillingCorrectionsTest`, `StorefrontApiIntegrationTest` y `EndToEndMultiRoleValidationTest`) están validadas estáticamente con PHPStan Nivel 7 y Pint; su ejecución completa requiere la instancia PostgreSQL de pruebas (`core_rec_testing`) activa.

---

## 5. Funcionalidades para Futuras Iteraciones

Las siguientes capacidades complementarias quedan proyectadas para futuras etapas de expansión productiva:

- **Firma Digital XAdES-BES en Producción SUNAT:** Incorporación de firmado criptográfico con certificado digital `.pfx`/`.p12` real sobre el XML UBL 2.1 generado por `Ubl21XmlBuilder` y homologación en entorno productivo SUNAT/OSE.
- **Cuentas por Pagar / Cobrar y Caja Bancos:** Cronogramas de vencimiento de crédito de proveedores y clientes, conciliación bancaria y arqueo de caja por turno.
- **Agrupamiento de Conexiones y Observabilidad:** Incorporación de PgBouncer para alta concurrencia multiempresa y paneles de monitoreo de colas y latencias.
