# Sprint 8: Notas de Venta, Formalización y Emisión Electrónica Extensible

## 1. Objetivo del Sprint

Implementar las Notas de Venta con sus estados y flujo de formalización sin doble rebaja de inventario, e integrar el módulo `sunat_billing` con una arquitectura extensible capaz de operar con **SUNAT Directo (UBL 2.1)** y con **proveedores PSE/OSE vía API REST** configurables por empresa.

---

### Historias de Usuario (HU)

| ID | Título | Criterios de Aceptación |
| :--- | :--- | :--- |
| **HU43** | Gestionar Notas de Venta y su formalización | 1. Emite `NV-XXXXXX` descontando stock atómicamente.<br/>2. Permite anular notas en estado `issued` revirtiendo stock.<br/>3. Formaliza notas a Boleta (`03`) o Factura (`01`) sin duplicar descuento de stock e impide anular notas ya formalizadas. |
| **HU44** | Configurar modalidad de emisión electrónica por empresa | 1. Soporta `sunat_direct` (UBL 2.1 + credenciales SOL/certificado cifrados) y `pse_ose_rest` (endpoint + token cifrado).<br/>2. Gestiona series y correlativos atómicos (`F001`, `B001`, `FC01`, `FD01`). |
| **HU45** | Emitir comprobantes electrónicos desde ventas y notas | 1. Valida RUC de 11 dígitos para Factura (`01`).<br/>2. Genera XML UBL 2.1, despacha al proveedor configurado y conserva XML + CDR particionados por empresa. |

---

## 2. Tablero KANBAN

- [x] **TASK-801:** Crear migración tenant `2026_11_21_000013_create_sales_notes_and_sunat_billing_tables.php` y actualizar `TenantProvisioningService`.
- [x] **TASK-802:** Implementar `SalesNote`, `SalesNoteItem`, `SalesNoteStatus`, `SalesNoteService` y `SalesNoteController`.
- [x] **TASK-803:** Implementar módulo `app/Modules/SunatBilling` (modelos, `Ubl21XmlBuilder`, `ElectronicBillingProviderInterface`, `SunatDirectProvider`, `PseOseRestProvider`, `ElectronicBillingProviderResolver`, `ElectronicBillingService`, `ElectronicBillingController`).
- [x] **TASK-804:** Construir vista SPA `resources/js/pages/company/billing/index.tsx`, agregar opción *Nota de Venta* en POS y enlace *Facturación SUNAT* en `AppSidebar`.
- [x] **TASK-805:** Redactar pruebas en `SalesNotesAndBillingTest.php` y validar con PHPStan Nivel 7, Pint, TypeScript y Vite Plus.
