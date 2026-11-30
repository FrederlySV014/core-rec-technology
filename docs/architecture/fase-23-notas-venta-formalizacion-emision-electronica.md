# Fase 23: Notas de Venta, Formalización y Motor de Emisión Electrónica Extensible

## 1. Resumen de Arquitectura y Alcance

La **Fase 23** (Sprint 6) separa la operación comercial interna de la emisión tributaria electrónica mediante dos componentes coordinados en la base de datos de cada empresa (`rec_tenant_{company_id}`):

1. **Notas de Venta (`sales_notes` / `sales_note_items`):**
    - Correlativo `NV-XXXXXX`, estados `issued`, `formalized` y `cancelled`.
    - Al emitirse (`issued`), descuenta stock atómicamente (`StockMovementType::Sale`, `reference_type = sales_note`).
    - Al anularse (`cancelled` desde `issued`), revierte stock con `StockMovementType::ReturnIn`.
    - Al formalizarse (`formalized`), emite Factura (`01`) o Boleta (`03`) electrónica **sin duplicar la rebaja de inventario** y bloquea la anulación directa de la nota.
2. **Motor de Emisión Electrónica Extensible (`app/Modules/SunatBilling`):**
    - Interfaz desacoplada [`ElectronicBillingProviderInterface`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/SunatBilling/Contracts/ElectronicBillingProviderInterface.php) resuelta dinámicamente por empresa mediante [`ElectronicBillingProviderResolver`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/SunatBilling/Services/ElectronicBillingProviderResolver.php):
        - **`sunat_direct` (prioridad inicial):** generación XML UBL 2.1 ([`Ubl21XmlBuilder`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/SunatBilling/Services/Ubl21XmlBuilder.php)), hash SHA-256, envío SOAP a SUNAT Beta/Producción y conservación de XML + CDR en `companies/{company_id}/billing/{Y}/{m}/`.
        - **`pse_ose_rest`:** adaptador HTTP REST autenticado con token cifrado hacia el endpoint del proveedor externo configurado por la empresa.
    - Credenciales sensibles (`sol_password`, `certificate_pem`, `certificate_password`, `pse_api_token`) cifradas en reposo mediante cast `encrypted`.
    - Control atómico de series y correlativos (`billing_series`) con bloqueo de fila (`lockForUpdate()`).

---

## 2. Base de Datos y Aprovisionamiento

- **Migración Tenant:** [`2026_11_21_000013_create_sales_notes_and_sunat_billing_tables.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/database/migrations/tenant/2026_11_21_000013_create_sales_notes_and_sunat_billing_tables.php).
- **Privilegios DML:** las 6 nuevas tablas (`sales_notes`, `sales_note_items`, `billing_settings`, `billing_series`, `electronic_documents`, `electronic_document_items`) registradas en `$erpTables` de [`TenantProvisioningService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/TenantProvisioningService.php).
