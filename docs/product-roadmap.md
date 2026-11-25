# Product Roadmap — REC Technology

**Proyecto:** Sistema Web de Gestión Comercial Multiempresa con Núcleo Administrativo Central  
**Organización:** REC Technology  
**Arquitectura:** Laravel 13, PostgreSQL 16 Multi-Tenant (Aislamiento físico por base de datos) e Inertia.js v3 con React 19  
**Periodo:** Sprints 2 a 7 (Continuación del Sprint 1 fundacional)

---

## 1. Matriz de Product Roadmap por Sprints de Lanzamiento

| Lista de HU Priorizada (IdHU: NombreHU) | Sprint 2<br/>**Core Administrativo Central** | Sprint 3<br/>**Gestión Comercial (I): Catálogo, Precios e Inventarios** | Sprint 4<br/>**Gestión Comercial (II): Clientes, Ventas POS y Centro de Mando** | Sprint 5<br/>**Gestión Comercial Avanzada: Inventario, Compras y Ventas** | Sprint 6<br/>**Notas de Venta y Facturación Electrónica SUNAT** | Sprint 7 (Cierre)<br/>**API Tienda Virtual, Respaldos y Validación Integral** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **HU11: Registrar empresa comercial** | **Completado** | | | | | |
| **HU12: Gestionar infraestructura PostgreSQL de empresas** | **Completado** | | | | | |
| **HU13: Emitir licencia de uso** | **Completado** | | | | | |
| **HU14: Renovar contrato de licencia** | **Completado** | | | | | |
| **HU15: Auditar eventos centrales de plataforma** | **Completado** | | | | | |
| **HU16: Gestionar catálogo de planes tarifarios B2B** | **Completado** | | | | | |
| **HU17: Registrar cobro de suscripción comercial** | **Completado** | | | | | |
| **HU18: Visualizar panel de control central** | **Completado** | | | | | |
| **HU19: Consultar expediente 360° de empresa** | **Completado** | | | | | |
| **HU20: Estructurar categorías jerárquicas** | | **Completado** | | | | |
| **HU21: Gestionar marcas comerciales** | | **Completado** | | | | |
| **HU22: Configurar listas de precios comerciales** | | **Completado** | | | | |
| **HU23: Definir escalas de precios por volumen** | | **Completado** | | | | |
| **HU24: Asignar régimen fiscal SUNAT a productos** | | **Completado** | | | | |
| **HU25: Administrar galería multimedia de productos** | | **Completado** | | | | |
| **HU26: Registrar presentaciones de empaque y atributos** | | **Completado** | | | | |
| **HU27: Controlar existencias en almacén y Kardex** | | **Completado** | | | | |
| **HU28: Registrar cliente comercial** | | | **Completado** | | | |
| **HU29: Operar terminal de venta en mostrador (POS)** | | | **Completado** | | | |
| **HU30: Calcular liquidación tributaria de la venta** | | | **Completado** | | | |
| **HU31: Emitir comprobante de venta e imprimir ticket** | | | **Completado** | | | |
| **HU32: Actualizar Kardex automático por venta** | | | **Completado** | | | |
| **HU33: Monitorear centro de mando comercial** | | | **Completado** | | | |
| **HU34: Registrar devoluciones y transferencias de inventario** | | | | **Completado** | | |
| **HU35: Ejecutar conteos físicos con conciliación al Kardex** | | | | **Completado** | | |
| **HU36: Configurar alertas de stock y auditar consistencia del Kardex** | | | | **Completado** | | |
| **HU37: Gestionar directorio de proveedores** | | | | **Completado** | | |
| **HU38: Registrar cotizaciones y órdenes de compra** | | | | **Completado** | | |
| **HU39: Registrar recepciones de mercadería con ingreso al Kardex** | | | | **Completado** | | |
| **HU40: Emitir y convertir cotizaciones de venta** | | | | **Completado** | | |
| **HU41: Aplicar descuentos por línea y globales con cálculo tributario** | | | | **Completado** | | |
| **HU42: Controlar ciclo de vida de pedidos y reversión de stock al anular** | | | | **Completado** | | |
| **HU43: Gestionar Notas de Venta y su formalización** | | | | | **Completado** | |
| **HU44: Configurar modalidad de emisión electrónica por empresa** | | | | | **Completado** | |
| **HU45: Emitir comprobantes electrónicos desde ventas y notas** | | | | | **Completado** | |
| **HU46: Consultar estados, reintentar errores y conservar XML/CDR** | | | | | **Completado** | |
| **HU47: Emitir Notas de Crédito, Notas de Débito y Comunicación de Baja** | | | | | **Completado** | |
| **HU48: Gestionar credenciales API por empresa** | | | | | | **Completado** |
| **HU49: Exponer API REST de catálogo, precios, stock y pedidos idempotentes** | | | | | | **Completado** |
| **HU50: Sincronizar plantillas de permisos y validar operación entre módulos** | | | | | | **Completado** |
| **HU51: Respaldar y restaurar bases PostgreSQL con integridad SHA-256** | | | | | | **Completado** |
| **HU52: Validar operación integral multirrol y errores de integración** | | | | | | **Completado** |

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

### Bloque de Lanzamiento 4 — Sprint 5: Gestión Comercial Avanzada — Inventario, Compras y Ciclo Completo de Ventas
* **Fases del Proyecto:** Fases 20, 21 y 22.
* **Propósito Técnico:** Consolidar el núcleo operativo avanzado del ERP dentro de cada base comercial aislada: control físico de inventario con devoluciones (`return_in`/`return_out`), transferencias HTTP, conteos físicos (`CF-XXXXXX`) con conciliación automática al Kardex, umbrales mín/máx con alertas multinivel y auditoría de consistencia; módulo completo de compras (`suppliers`, `COTC-`, `OC-`, recepciones `REC-` con ingreso exclusivo por cantidades recibidas); y evolución del ciclo de ventas con cotizaciones (`COTV-`), descuentos por línea y globales con prorrateo tributario SUNAT y ciclo de vida de pedidos (`draft → confirmed → completed / cancelled`) con reversión atómica de stock.
* **Alcance de HUs:** HU34 a HU42 (9 Historias de Usuario).

### Bloque de Lanzamiento 5 — Sprint 6: Notas de Venta, Facturación Electrónica y Documentos de Corrección SUNAT
* **Fases del Proyecto:** Fases 23 y 24.
* **Propósito Técnico:** Implementar las Notas de Venta (`NV-XXXXXX`) con estados `issued`/`formalized`/`cancelled` y formalización sin doble rebaja de inventario, junto con el módulo extensible `app/Modules/SunatBilling` detrás de `ElectronicBillingProviderInterface` soportando **SUNAT Directo (UBL 2.1)** y **PSE/OSE REST** configurables por empresa, series atómicas, conservación aislada de XML/CDR, consulta de estados/CDR, reintentos controlados (`attempts_count`), **Notas de Crédito (`07`)** con reingreso opcional al Kardex, **Notas de Débito (`08`)** y **Comunicación de Baja (`RA-YYYYMMDD-XXXXX`)**.
* **Alcance de HUs:** HU43 a HU47 (5 Historias de Usuario).

### Bloque de Lanzamiento 6 — Sprint 7 (Cierre): API Tienda Virtual, Integración Transversal, Respaldos y Validación Integral
* **Fases del Proyecto:** Fases 25 y 26.
* **Propósito Técnico:** Exponer el módulo `storefront_api` mediante API REST (`/api/v1/storefront/*`) autenticada por empresa (`storefront_api_keys` SHA-256 + `AuthenticateStorefrontApiKey`) para sincronizar productos, precios, stock y pedidos online idempotentes (`external_reference`) desde tiendas virtuales externas; habilitar `RoleTemplateSyncService` (`iam:sync-role-templates`); implementar respaldos y restauración PostgreSQL con verificación SHA-256 y protección anti-cruce (`DatabaseBackupService`, `db:backup-system`, `db:restore-tenant`); y certificar el cierre mediante pruebas integrales multirrol (`EndToEndMultiRoleValidationTest.php`).
* **Alcance de HUs:** HU48 a HU52 (5 Historias de Usuario).
