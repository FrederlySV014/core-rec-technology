# Fase 24: Consulta de Estados/CDR, Resiliencia ante Errores, Conservación y Documentos de Corrección

## 1. Resumen de Arquitectura y Alcance

La **Fase 24** (Sprint 6) completa el ciclo operativo y de cumplimiento de **Facturación Electrónica (`app/Modules/SunatBilling`)**:

- **Tratamiento de Errores y Reintentos (`retryEmission`):** Permite reintentar comprobantes en estado `pending` o `rejected` conservando el XML original, incrementando `attempts_count` y registrando el detalle de respuesta/CDR del proveedor.
- **Consulta de Estados (`queryDocumentStatus`):** Consulta el estado actualizado del comprobante ante el proveedor configurado (`sunat_direct` o `pse_ose_rest`) y sincroniza el CDR.
- **Conservación Documental Aislada:** Descarga autenticada de **XML UBL 2.1** (`GET /billing/documents/{document}/xml`) y **CDR** (`GET /billing/documents/{document}/cdr`) desde almacenamiento particionado `companies/{company_id}/billing/{Y}/{m}/`.
- **Documentos de Corrección SUNAT:**
    - **Nota de Crédito Electrónica (`07`):** Series `FC01`/`BC01`, XML `<CreditNote>` con `<cac:DiscrepancyResponse>` y `<cac:BillingReference>`, y reingreso atómico opcional al inventario (`StockMovementType::ReturnIn`, `reference_type = credit_note`) protegido contra doble restitución.
    - **Nota de Débito Electrónica (`08`):** Series `FD01`/`BD01`, XML `<DebitNote>` con `<cac:RequestedMonetaryTotal>`.
    - **Comunicación de Baja:** Registro de baja sobre comprobantes aceptados/observados con ticket `RA-YYYYMMDD-XXXXX` y estado `voided`, protegido con el permiso `billing.invoices.cancel`.
