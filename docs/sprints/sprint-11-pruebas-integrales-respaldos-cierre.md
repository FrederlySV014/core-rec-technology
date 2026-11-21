# Sprint 11 (Cierre): Pruebas Integrales Multirrol, Respaldo/Restauración y Estabilización

## 1. Objetivo del Sprint

Validar de forma integral el sistema completo con los roles definidos (`company_owner`, `company_admin`, `warehouse_keeper`, `sales_cashier`), asegurar aislamiento multiempresa, manejo de errores de integración, respaldo y restauración verificada de bases PostgreSQL (central y tenants), y cerrar las auditorías de calidad estática y de compilación.

---

### Historias de Usuario (HU)

| ID | Título | Criterios de Aceptación |
| :--- | :--- | :--- |
| **HU51** | Respaldar y restaurar bases PostgreSQL con integridad SHA-256 | 1. `php artisan db:backup-system` genera respaldos `.sql` + manifiesto `.manifest.json` con SHA-256 para `central` y tenants.<br/>2. `php artisan db:restore-tenant` verifica checksum, bloquea restauración cruzada entre empresas y re-aplica privilegios DML mínimos (`rec_app_{id}`). |
| **HU52** | Validar operación integral multirrol y errores de integración | 1. Verifica matriz de permisos de los 4 roles empresariales.<br/>2. Verifica aislamiento entre Empresa A y Empresa B.<br/>3. Verifica flujo completo compras → inventario → ventas → facturación (con fallo 503 + reintento) → consistencia de Kardex. |

---

## 2. Tablero KANBAN

- [x] **TASK-1101:** Implementar `DatabaseBackupService` con `backupCentral`, `backupTenant`, `verifyBackupIntegrity` y `restoreTenant`.
- [x] **TASK-1102:** Implementar comandos Artisan `db:backup-system` y `db:restore-tenant`.
- [x] **TASK-1103:** Implementar batería integral `EndToEndMultiRoleValidationTest.php`.
- [x] **TASK-1104:** Ejecutar auditoría integral de calidad (PHPStan Nivel 7, Pint, TypeScript, Vite Plus) y documentar cierre en `docs/`.
