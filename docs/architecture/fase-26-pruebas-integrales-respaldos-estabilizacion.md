# Fase 26: Pruebas Integrales Multirrol, Respaldo/Restauración PostgreSQL y Estabilización Final

## 1. Resumen de Arquitectura y Alcance

La **Fase 26** (Sprint 7 — Cierre) culmina la validación integral del **Sistema de Gestión Empresarial REC Technology CORE** cubriendo:

1. **Respaldo y Restauración Verificada de PostgreSQL ([`DatabaseBackupService`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Provisioning/Services/DatabaseBackupService.php)):**
    - Respaldo de base `central` y bases comerciales `rec_tenant_{company_id}` vía `pg_dump` con generación de manifiesto JSON y checksum **SHA-256**.
    - Verificación previa de integridad (`verifyBackupIntegrity`) detectando respaldos alterados o corruptos.
    - Protección anti-cruce en `restoreTenant()`: impide restaurar un respaldo perteneciente a la Empresa A sobre la Empresa B y re-aplica `TenantProvisioningService::grantErpPrivileges()` post-restauración para preservar el límite DML mínimo (`rec_app_{id}`) y la inmutabilidad de `tenant_identity`.
    - Comandos Artisan operativos:
        - `php artisan db:backup-system [--company={slug}] [--all-tenants]`
        - `php artisan db:restore-tenant {slug} {path} [--force]`
2. **Batería de Pruebas Integrales Multirrol ([`EndToEndMultiRoleValidationTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/EndToEndMultiRoleValidationTest.php)):**
    - Valida los 4 roles reales materializados desde `role_templates` (`company_owner`, `company_admin`, `warehouse_keeper`, `sales_cashier`), aislamiento entre Empresas A y B, flujos completos de inventario, compras, ventas, facturación electrónica, recuperación de errores HTTP 503 de integración e integridad/aislamiento de respaldos.
