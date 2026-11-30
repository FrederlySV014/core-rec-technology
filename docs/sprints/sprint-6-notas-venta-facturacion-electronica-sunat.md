# Sprint 6: Notas de Venta, Facturación Electrónica y Documentos de Corrección SUNAT

## 1. Objetivo del Sprint

Implementar el ciclo documental y tributario completo del sistema comercial (Fases 23 y 24), separando limpiamente la operación comercial interna de la emisión electrónica fiscal:

1. **Notas de Venta y Motor de Emisión Electrónica Extensible (Fase 23):** emisión de Notas de Venta (`NV-XXXXXX`) con estados (`issued`, `formalized`, `cancelled`) y formalización a Boleta/Factura sin duplicar rebajas de stock, junto con el módulo `app/Modules/SunatBilling` desacoplado detrás de `ElectronicBillingProviderInterface` soportando **SUNAT Directo (UBL 2.1)** y **PSE/OSE REST** configurables por empresa, series atómicas y conservación aislada de XML/CDR.
2. **Resiliencia, Consulta de Estados/CDR y Documentos de Corrección (Fase 24):** consulta de estados y CDR, reintentos controlados ante errores de red o rechazo (`attempts_count`), descarga de XML/CDR y emisión de **Notas de Crédito (`07`)** con reingreso opcional al Kardex, **Notas de Débito (`08`)** y **Comunicación de Baja (`RA-YYYYMMDD-XXXXX`)**.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID       | Título                                                          | Estructura (Como / Quiero / Para)                                                                                                                                                                                                                                                              | Criterios de Aceptación                                                                                                                                                                                                                                                                                                                                | Dependencias (ID de historias de las que depende) |
| :------- | :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ |
| **HU43** | Gestionar Notas de Venta y su formalización                     | **Como** Cajero / Administrador Comercial<br/>**Quiero** emitir Notas de Venta internas, anularlas si aún no se formalizan o convertirlas posteriormente en Boleta/Factura electrónica<br/>**Para** agilizar despachos internos sin perder trazabilidad ni duplicar descuentos de inventario.  | 1. Emite `NV-XXXXXX` descontando stock atómicamente.<br/>2. Permite anular notas en estado `issued` revirtiendo stock vía `ReturnIn`.<br/>3. Formaliza notas a Boleta (`03`) o Factura (`01`) sin duplicar descuento de stock e impide anular notas ya formalizadas.                                                                                   | HU32, HU41                                        |
| **HU44** | Configurar modalidad de emisión electrónica por empresa         | **Como** Administrador de Empresa<br/>**Quiero** elegir entre SUNAT Directo (UBL 2.1) o proveedor PSE/OSE REST y administrar mis series electrónicas<br/>**Para** adaptar la facturación a la infraestructura fiscal de cada empresa cliente.                                                  | 1. Soporta `sunat_direct` (UBL 2.1 + credenciales SOL/certificado cifrados en reposo) y `pse_ose_rest` (endpoint + token cifrado).<br/>2. Gestiona series y correlativos atómicos con `lockForUpdate()` (`F001`, `B001`, `FC01`, `BC01`, `FD01`, `BD01`).                                                                                              | HU13                                              |
| **HU45** | Emitir comprobantes electrónicos desde ventas y notas           | **Como** Cajero / Facturador<br/>**Quiero** emitir Facturas (`01`) y Boletas (`03`) electrónicas vinculadas a ventas o notas de venta<br/>**Para** cumplir con la normativa SUNAT conservando los archivos XML y CDR de forma aislada.                                                         | 1. Valida RUC de 11 dígitos para Factura (`01`).<br/>2. Genera XML UBL 2.1 (`Ubl21XmlBuilder`), calcula hash SHA-256, despacha al proveedor configurado y conserva XML + CDR particionados en `companies/{company_id}/billing/...`.                                                                                                                    | HU43, HU44                                        |
| **HU46** | Consultar estados, reintentar errores y conservar XML/CDR       | **Como** Administrador / Facturador<br/>**Quiero** consultar el estado/CDR de comprobantes emitidos, reintentar envíos fallidos y descargar XML/CDR<br/>**Para** garantizar continuidad operativa ante intermitencias de red o rechazos temporales de SUNAT/PSE.                               | 1. Reintenta comprobantes en estado `pending` o `rejected` incrementando `attempts_count` y registrando el último mensaje/código.<br/>2. Consulta estado actualizado en SUNAT Directo o PSE/OSE.<br/>3. Permite descargar los archivos XML y CDR conservados por empresa.                                                                              | HU45                                              |
| **HU47** | Emitir Notas de Crédito, Notas de Débito y Comunicación de Baja | **Como** Administrador / Supervisor de Facturación<br/>**Quiero** emitir Notas de Crédito, Notas de Débito y Comunicaciones de Baja sobre comprobantes aceptados<br/>**Para** corregir montos, anular operaciones válidamente ante SUNAT y reingresar mercadería al Kardex cuando corresponda. | 1. Emite Nota de Crédito (`07`, `FC01`/`BC01`) con XML `<CreditNote>` y reingreso atómico opcional al Kardex (`ReturnIn`) sin duplicar devoluciones.<br/>2. Emite Nota de Débito (`08`, `FD01`/`BD01`) con XML `<DebitNote>`.<br/>3. Registra Comunicación de Baja (`RA-YYYYMMDD-XXXXX`, estado `voided`) exigiendo permiso `billing.invoices.cancel`. | HU34, HU45, HU46                                  |

---

## 2. Tablero KANBAN (Estado Inicial — Pendientes)

- [ ] **TASK-601:** Crear migración tenant `2026_11_21_000013_create_sales_notes_and_sunat_billing_tables.php` y actualizar `TenantProvisioningService`.
- [ ] **TASK-602:** Implementar `SalesNote`, `SalesNoteItem`, `SalesNoteStatus`, `SalesNoteService` y `SalesNoteController`.
- [ ] **TASK-603:** Implementar módulo `app/Modules/SunatBilling` (modelos, `Ubl21XmlBuilder`, `ElectronicBillingProviderInterface`, `SunatDirectProvider`, `PseOseRestProvider`, `ElectronicBillingProviderResolver`).
- [ ] **TASK-604:** Desarrollar `ElectronicBillingService` cubriendo emisión de Boletas/Facturas, consulta de estados/CDR, reintentos (`attempts_count`), Notas de Crédito (`07`) con restock opcional, Notas de Débito (`08`) y Comunicación de Baja (`RA-`).
- [ ] **TASK-605:** Implementar `ElectronicBillingController`, FormRequests y rutas de emisión, descarga XML/CDR, consulta, reintento, NC, ND y baja en `routes/web.php`.
- [ ] **TASK-606:** Construir vista SPA `resources/js/pages/company/billing/index.tsx` (Comprobantes, Notas de Venta, Series, Configuración de Emisor y modal de NC/ND), agregar _Nota de Venta_ en POS y enlace _Facturación SUNAT_ en `AppSidebar`.
- [ ] **TASK-607:** Redactar pruebas en `SalesNotesAndBillingTest.php` y `ElectronicBillingCorrectionsTest.php` y verificar calidad (PHPStan Nivel 7, Pint, TypeScript, Biome y Vite Plus).

---

## 3. Incremento del Sprint (Entregables de Software)

### 3.1 Capa de Base de Datos Comercial (PostgreSQL Tenant)

- [`2026_11_21_000013_create_sales_notes_and_sunat_billing_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000013_create_sales_notes_and_sunat_billing_tables.php): tablas `sales_notes`, `sales_note_items`, `electronic_billing_settings`, `electronic_document_series`, `electronic_documents` y `electronic_document_items`.
- Actualización de `$erpTables` en [`TenantProvisioningService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/TenantProvisioningService.php).

### 3.2 Lógica de Negocio y Servicios de Dominio

- **Notas de Venta (`app/Modules/Sales`):** [`SalesNoteService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Services/SalesNoteService.php) y [`SalesNoteController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Sales/Http/Controllers/SalesNoteController.php).
- **Facturación Electrónica (`app/Modules/SunatBilling`):**
    - [`Ubl21XmlBuilder.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/SunatBilling/Services/Ubl21XmlBuilder.php): generación XML UBL 2.1 (`Invoice`, `CreditNote`, `DebitNote`).
    - [`SunatDirectProvider.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/SunatBilling/Providers/SunatDirectProvider.php) y [`PseOseRestProvider.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/SunatBilling/Providers/PseOseRestProvider.php).
    - [`ElectronicBillingService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/SunatBilling/Services/ElectronicBillingService.php) y [`ElectronicBillingController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/SunatBilling/Http/Controllers/ElectronicBillingController.php).

### 3.3 Vistas de Usuario en React / Inertia v3

- [`resources/js/pages/company/billing/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/billing/index.tsx): panel unificado de Comprobantes Electrónicos (acciones XML, CDR, Estado, Reintento, NC/ND y Baja), Notas de Venta, Series y Configuración de Emisor (SUNAT Directo / PSE-OSE).
- [`resources/js/pages/company/sales/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/sales/index.tsx): emisión directa de _Nota de Venta_ desde el POS.
- [`resources/js/components/app-sidebar.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/components/app-sidebar.tsx): enlace _Facturación SUNAT_.

### 3.4 Métricas de Verificación y Calidad

- **Suites de Pruebas Automatizadas (Pest):**
    - [`SalesNotesAndBillingTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/SalesNotesAndBillingTest.php)
    - [`ElectronicBillingCorrectionsTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/ElectronicBillingCorrectionsTest.php)
- **Calidad Estática y Compilación:** PHPStan Nivel 7 (0 errores), Laravel Pint limpio, TypeScript (`tsc --noEmit`, 0 errores), Vite Plus (`vp check` y `vp build` sin errores).

---

## 4. Tablero KANBAN (Estado Final — Terminados)

- [x] **TASK-601:** Migración tenant `2026_11_21_000013_create_sales_notes_and_sunat_billing_tables.php` y privilegios DML.
- [x] **TASK-602:** Modelos, servicio y controlador de Notas de Venta con formalización segura.
- [x] **TASK-603:** Arquitectura extensible `SunatBilling` (`Ubl21XmlBuilder`, `SunatDirectProvider`, `PseOseRestProvider`, `Resolver`).
- [x] **TASK-604:** `ElectronicBillingService` completo (emisión, consulta CDR, reintentos, NC `07`, ND `08` y Baja `RA-`).
- [x] **TASK-605:** `ElectronicBillingController`, FormRequests y rutas HTTP.
- [x] **TASK-606:** Vista SPA `billing/index.tsx`, opción Nota de Venta en POS y enlace en `AppSidebar`.
- [x] **TASK-607:** Pruebas automatizadas y verificación integral (PHPStan Nivel 7, Pint, TypeScript, Vite Plus).
