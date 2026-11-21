# Product Roadmap — REC Technology

**Proyecto:** Sistema Web de Gestión Comercial Multiempresa con Núcleo Administrativo Central  
**Organización:** REC Technology  
**Arquitectura:** Laravel 13, PostgreSQL 16 Multi-Tenant (Aislamiento físico por base de datos) e Inertia.js v3 con React 19  
**Periodo:** Sprints 2, 3, 4 y 5 (Continuación del Sprint 1 fundacional)

---

## 1. Matriz de Product Roadmap por Sprints de Lanzamiento

| Lista de HU Priorizada (IdHU: NombreHU) | Lanzamiento: Sprint 2<br/>**Core Administrativo Central** | Lanzamiento: Sprint 3<br/>**Gestión Comercial (I): Catálogo, Precios e Inventarios** | Lanzamiento: Sprint 4<br/>**Gestión Comercial (II): Clientes, Ventas POS y Centro de Mando** | Lanzamiento: Sprint 5<br/>**Inventario Avanzado: Conteos, Devoluciones, Kardex y Alertas** |
| :--- | :---: | :---: | :---: | :---: |
| **HU11: Registrar empresa comercial** | **Completado**<br/>*(Alta central y roles)* | | | |
| **HU12: Gestionar infraestructura PostgreSQL de empresas** | **Completado**<br/>*(Aprovisionamiento y DDL)* | | | |
| **HU13: Emitir licencia de uso** | **Completado**<br/>*(Contratos y módulos)* | | | |
| **HU14: Renovar contrato de licencia** | **Completado**<br/>*(Vigencias y gracia)* | | | |
| **HU15: Auditar eventos centrales de plataforma** | **Completado**<br/>*(Trazabilidad forense)* | | | |
| **HU16: Gestionar catálogo de planes tarifarios B2B** | **Completado**<br/>*(Planes y precios base)* | | | |
| **HU17: Registrar cobro de suscripción comercial** | **Completado**<br/>*(Cobranza y 18% IGV)* | | | |
| **HU18: Visualizar panel de control central** | **Completado**<br/>*(Métricas MRR / ARR)* | | | |
| **HU19: Consultar expediente 360° de empresa** | **Completado**<br/>*(Salud B2B y disco PG)* | | | |
| **HU20: Estructurar categorías jerárquicas** | | **Completado**<br/>*(Árbol recursivo multinivel)* | | |
| **HU21: Gestionar marcas comerciales** | | **Completado**<br/>*(Directorio y slug único)* | | |
| **HU22: Configurar listas de precios comerciales** | | **Completado**<br/>*(PEN/USD y predeterminada)* | | |
| **HU23: Definir escalas de precios por volumen** | | **Completado**<br/>*(Descuentos por cantidad)* | | |
| **HU24: Asignar régimen fiscal SUNAT a productos** | | **Completado**<br/>*(Gravado, exonerado, inafecto)* | | |
| **HU25: Administrar galería multimedia de productos** | | **Completado**<br/>*(Fotos aisladas y portada)* | | |
| **HU26: Registrar presentaciones de empaque y atributos** | | **Completado**<br/>*(Empaques y JSONB GIN)* | | |
| **HU27: Controlar existencias en almacén y Kardex** | | **Completado**<br/>*(Sedes, saldos y Kardex)* | | |
| **HU28: Registrar cliente comercial** | | | **Completado**<br/>*(DNI / RUC / CE y contacto)* | |
| **HU29: Operar terminal de venta en mostrador (POS)** | | | **Completado**<br/>*(Punto de venta y canasta)* | |
| **HU30: Calcular liquidación tributaria de la venta** | | | **Completado**<br/>*(Subtotal, IGV y total)* | |
| **HU31: Emitir comprobante de venta e imprimir ticket** | | | **Completado**<br/>*(Correlativo y ticket térmico)* | |
| **HU32: Actualizar Kardex automático por venta** | | | **Completado**<br/>*(Descuento atómico de stock)* | |
| **HU33: Monitorear centro de mando comercial** | | | **Completado**<br/>*(KPIs en vivo y accesos directos)* | |
| **HU34: Registrar devoluciones y transferencias de inventario** | | | | **Completado**<br/>*(Devoluciones y traslados HTTP)* |
| **HU35: Ejecutar conteos físicos con conciliación al Kardex** | | | | **Completado**<br/>*(Sesiones CF y ajustes automáticos)* |
| **HU36: Configurar alertas de stock y auditar consistencia del Kardex** | | | | **Completado**<br/>*(Umbrales mín/máx y auditoría)* |

---

## 2. Descripción de los Bloques de Lanzamiento (Releases)

### Bloque de Lanzamiento 1 — Sprint 2: Core Administrativo Central
* **Fases del Proyecto:** Fases 8, 9, 10, 11, 12 y 13.
* **Propósito Técnico:** Consolidar el plano de control central del software para la administración multiempresa, permitiendo a los operadores gestionar el ciclo de vida de las empresas clientes, aprovisionar infraestructura aislada en PostgreSQL, administrar licencias con control acíclico de dependencias entre módulos, facturar suscripciones B2B con desglose tributario del 18% IGV y supervisar el negocio mediante un dashboard ejecutivo y expedientes 360° con telemetría de almacenamiento en disco (`pg_database_size`).
* **Alcance de HUs:** HU11 a HU19 (9 Historias de Usuario).

### Bloque de Lanzamiento 2 — Sprint 3: Gestión Comercial (I) — Catálogo, Precios e Inventario
* **Fases del Proyecto:** Fases 14, 15, 16 y 17.
* **Propósito Técnico:** Construir las bases maestras del sistema operativo comercial dentro de la base de datos independiente de cada empresa (`rec_tenant_{id}`), dotando al catálogo de una jerarquía recursiva de categorías, marcas comerciales, motor de precios múltiples con tramos de volumen y clasificación fiscal SUNAT (bienes/servicios, gravados, exonerados e inafectos), galería multimedia particionada por tenant, atributos técnicos en formato JSONB indexados con PostgreSQL GIN y gestión física de existencias en almacenes con Kardex permanente y bloqueo pesimista (`lockForUpdate()`).
* **Alcance de HUs:** HU20 a HU27 (8 Historias de Usuario).

### Bloque de Lanzamiento 3 — Sprint 4: Gestión Comercial (II) — Clientes, Ventas POS y Centro de Mando
* **Fases del Proyecto:** Fases 18 y 19.
* **Propósito Técnico:** Cerrar el flujo transaccional comercial diario de mostrador (Punto de Venta / POS), permitiendo registrar clientes bajo normas de identificación peruanas (DNI, RUC, CE, Pasaporte), despachar órdenes con liquidación automática de impuestos, emitir comprobantes con tickets térmicos para impresión, rebajar el stock en el Kardex de forma atómica y unificar la experiencia directiva en un Centro de Mando Comercial (`workspace.tsx`) con indicadores en tiempo real y desconexión per-request garantizada en el bloque `finally`.
* **Alcance de HUs:** HU28 a HU33 (6 Historias de Usuario).

### Bloque de Lanzamiento 4 — Sprint 5: Inventario Avanzado — Ajustes, Devoluciones, Conteos Físicos, Kardex y Alertas
* **Fases del Proyecto:** Fase 20.
* **Propósito Técnico:** Completar el control físico de inventario con devoluciones tipificadas (`return_in`, `return_out`), transferencias entre almacenes vía HTTP, sesiones de conteo físico (`inventory_counts`, `CF-XXXXXX`) con conciliación automática de diferencias al Kardex (`count_in`, `count_out`), configuración de umbrales mínimos y máximos con alertas multinivel (`out_of_stock`, `low_stock`, `over_stock`), filtros avanzados en el Kardex y verificación matemática de consistencia de movimientos (`GET /inventory/consistency`).
* **Alcance de HUs:** HU34 a HU36 (3 Historias de Usuario).

### Bloque de Lanzamiento 5 — Sprint 6: Compras y Proveedores — Cotizaciones, Órdenes y Recepción
* **Fases del Proyecto:** Fase 21.
* **Propósito Técnico:** Implementar el módulo `purchases` en la base comercial independiente de cada empresa (`suppliers`, `purchase_quotes`, `purchase_orders`, `purchase_receipts`), asegurando que cotizaciones y órdenes de compra no alteren existencias y que únicamente las cantidades recibidas generen ingresos atómicos al inventario y al Kardex (`StockMovementType::Purchase`).
* **Alcance de HUs:** HU37 a HU39 (3 Historias de Usuario).

### Bloque de Lanzamiento 6 — Sprint 7: Ciclo Completo de Ventas — Cotizaciones, Pedidos, Descuentos y Reglas de Stock
* **Fases del Proyecto:** Fase 22.
* **Propósito Técnico:** Evolucionar el módulo `sales` incorporando cotizaciones de venta (`COTV-XXXXXX`), descuentos por ítem y globales con prorrateo tributario SUNAT (`SalesCalculationService`), ciclo de vida de pedidos (`draft → confirmed → completed / cancelled`) y reglas estrictas de descuento único y reversión atómica de stock al anular (`StockMovementType::ReturnIn`).
* **Alcance de HUs:** HU40 a HU42 (3 Historias de Usuario).

### Bloque de Lanzamiento 7 — Sprint 8: Notas de Venta, Formalización y Emisión Electrónica Extensible
* **Fases del Proyecto:** Fase 23.
* **Propósito Técnico:** Implementar Notas de Venta (`NV-XXXXXX`) con estados `issued`/`formalized`/`cancelled` y formalización sin doble rebaja de inventario, junto con el módulo `app/Modules/SunatBilling` desacoplado detrás de `ElectronicBillingProviderInterface` soportando **SUNAT Directo (UBL 2.1)** y **PSE/OSE REST** configurables por empresa, series atómicas y conservación aislada de XML y CDR.
* **Alcance de HUs:** HU43 a HU45 (3 Historias de Usuario).

### Bloque de Lanzamiento 8 — Sprint 9: Consulta de Estados/CDR, Resiliencia y Documentos de Corrección
* **Fases del Proyecto:** Fase 24.
* **Propósito Técnico:** Completar el cumplimiento electrónico con consulta de estados/CDR, reintentos controlados ante errores de red/rechazo (`attempts_count`), descarga de XML y CDR, emisión de **Notas de Crédito (`07`)** con reingreso opcional al Kardex, **Notas de Débito (`08`)** y **Comunicación de Baja (`RA-YYYYMMDD-XXXXX`)**.
* **Alcance de HUs:** HU46 y HU47 (2 Historias de Usuario).

### Bloque de Lanzamiento 9 — Sprint 10: API REST de Integración Tienda Virtual e Integración Transversal
* **Fases del Proyecto:** Fase 25.
* **Propósito Técnico:** Exponer el módulo `storefront_api` mediante API REST (`/api/v1/storefront/*`) autenticada por empresa (`storefront_api_keys` SHA-256 + `AuthenticateStorefrontApiKey`) para sincronizar productos, precios, stock y pedidos online idempotentes (`external_reference`), junto con `RoleTemplateSyncService` (`iam:sync-role-templates`) y validación de flujos entre módulos.
* **Alcance de HUs:** HU48 a HU50 (3 Historias de Usuario).

### Bloque de Lanzamiento 10 — Sprint 11 (Cierre): Pruebas Integrales Multirrol, Respaldos y Estabilización
* **Fases del Proyecto:** Fase 26.
* **Propósito Técnico:** Implementar respaldos y restauración PostgreSQL con verificación SHA-256 y protección anti-cruce (`DatabaseBackupService`, `db:backup-system`, `db:restore-tenant`) y ejecutar la batería de pruebas integrales multirrol (`EndToEndMultiRoleValidationTest.php`) cubriendo aislamiento, permisos, inventario, compras, ventas, facturación y errores de integración.
* **Alcance de HUs:** HU51 y HU52 (2 Historias de Usuario).

