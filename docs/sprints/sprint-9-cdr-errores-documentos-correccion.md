# Sprint 9: Consulta de Estados/CDR, Resiliencia ante Errores y Documentos de Corrección

## 1. Objetivo del Sprint

Asegurar la resiliencia operativa de la facturación electrónica mediante consulta de estados/CDR, reintentos controlados ante errores de red o rechazo, conservación descargable de XML/CDR e incorporación de los documentos de corrección SUNAT (**Notas de Crédito**, **Notas de Débito** y **Comunicación de Baja**).

---

### Historias de Usuario (HU)

| ID | Título | Criterios de Aceptación |
| :--- | :--- | :--- |
| **HU46** | Consultar estados, reintentar errores y conservar XML/CDR | 1. Reintenta comprobantes `pending`/`rejected` incrementando `attempts_count`.<br/>2. Consulta estado actualizado en SUNAT o PSE/OSE.<br/>3. Permite descargar XML y CDR conservados por empresa. |
| **HU47** | Emitir Notas de Crédito, Notas de Débito y Comunicación de Baja | 1. Emite Nota de Crédito (`07`, `FC01`/`BC01`) con XML `<CreditNote>` y reingreso opcional al Kardex (`ReturnIn`) sin duplicar devoluciones.<br/>2. Emite Nota de Débito (`08`, `FD01`/`BD01`) con XML `<DebitNote>`.<br/>3. Registra Comunicación de Baja (`RA-YYYYMMDD-XXXXX`, estado `voided`) exigiendo permiso `billing.invoices.cancel`. |

---

## 2. Tablero KANBAN

- [x] **TASK-901:** Implementar `retryEmission`, `queryDocumentStatus`, `issueCreditNote`, `issueDebitNote` y `voidDocument` en `ElectronicBillingService`.
- [x] **TASK-902:** Exponer endpoints de descarga CDR, consulta de estado, reintento, NC, ND y baja en `ElectronicBillingController` y `routes/web.php`.
- [x] **TASK-903:** Actualizar `resources/js/pages/company/billing/index.tsx` con acciones CDR/Estado/Reintentar/Baja y modal de Nota de Crédito / Débito.
- [x] **TASK-904:** Redactar pruebas en `ElectronicBillingCorrectionsTest.php` y validar calidad (PHPStan Nivel 7, Pint, TypeScript, Vite Plus).
