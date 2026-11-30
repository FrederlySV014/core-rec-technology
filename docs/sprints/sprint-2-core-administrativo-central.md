# Sprint 2: Core Administrativo Central — Gobernanza de Empresas, Licenciamiento, Cobranza B2B y Panel Ejecutivo

## 1. Objetivo del Sprint

Implementar y consolidar el Núcleo Administrativo Central (Core Administrativo) del sistema web mediante una arquitectura modular en Laravel 13 y PostgreSQL 16, integrando en una interfaz de usuario reactiva (Inertia v3 / React 19) la gobernanza integral de empresas clientes, el aprovisionamiento y migración visual de bases de datos PostgreSQL aisladas, el ciclo de vida de licencias con control de dependencias de módulos, el libro mayor de facturación y cobranza B2B con régimen SUNAT (18% IGV), la bitácora de auditoría forense y un panel de control ejecutivo con expediente 360° y monitoreo del consumo físico de almacenamiento.

---

### Tabla de Redacción de Historias de Usuario (HU)

| ID       | Título                                           | Estructura (Como / Quiero / Para)                                                                                                                                                                                                                                                                        | Criterios de Aceptación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Dependencias (ID de historias de las que depende) |
| :------- | :----------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------ |
| **HU11** | Registrar empresa comercial                      | **Como** Operador de Administración Central<br/>**Quiero** registrar nuevas empresas clientes especificando razón social, nombre comercial, RUC y correo de contacto<br/>**Para** incorporarlas formalmente al sistema y habilitar la materialización de sus roles administrativos estándar.             | 1. Valida unicidad de RUC (11 dígitos) y formato de slug comercial en la base de datos central.<br/>2. Clona automáticamente las plantillas maestras (`role_templates`) hacia roles propios de la empresa (`company_roles`).<br/>3. Permite designar opcionalmente un usuario titular activo (`is_owner = true`) en el acto de registro.<br/>4. Registra el evento de creación en la bitácora central de auditoría (`CentralAuditLog`).                                                                       | HU01, HU04                                        |
| **HU12** | Gestionar infraestructura PostgreSQL de empresas | **Como** Administrador de Infraestructura del Core<br/>**Quiero** aprovisionar, reintentar y ejecutar migraciones de bases de datos PostgreSQL desde la interfaz gráfica<br/>**Para** asegurar que cada empresa cuente con su esquema físico aislado sin requerir acceso manual por consola de comandos. | 1. Ejecuta el pipeline de aprovisionamiento físico creando la base de datos `rec_tenant_{id}` y los usuarios técnicos `rec_mig_{id}` y `rec_app_{id}`.<br/>2. Ofrece botón de reintento forzado (`--force`) en caso de estados fallidos (`failed`).<br/>3. Permite aplicar migraciones comerciales incrementales (`POST /provision/migrate`) en caliente sin alterar la conexión central.<br/>4. Presenta una bitácora interactiva de pasos (`ProvisioningLog`) con marcas de tiempo y estados de cada etapa. | HU05, HU11                                        |
| **HU13** | Emitir licencia de uso                           | **Como** Gestor de Licenciamiento Central<br/>**Quiero** emitir contratos de licencia vinculando un plan, cupo de usuarios, fechas de vigencia y catálogo de módulos<br/>**Para** autorizar y delimitar formalmente las capacidades operativas de cada empresa cliente.                                  | 1. Genera una clave de licencia criptográfica única con prefijo `LIC-` y calcula automáticamente la fecha efectiva de término (`effective_ends_at`).<br/>2. Valida estrictamente el grafo de dependencias de módulos impidiendo deseleccionar el núcleo comercial o módulos prerrequisito.<br/>3. Impide que una empresa mantenga más de un contrato activo con vigencias superpuestas.<br/>4. Notifica y audita la emisión en el libro mayor central.                                                        | HU11                                              |
| **HU14** | Renovar contrato de licencia                     | **Como** Gestor de Licenciamiento Central<br/>**Quiero** procesar la renovación de contratos comerciales próximos a vencer o vencidos<br/>**Para** extender la vigencia del servicio garantizando continuidad operativa sin solapamiento de periodos de gracia.                                          | 1. Trunca automáticamente el período de gracia de la licencia anterior (`adjustPreviousGracePeriodForRenewal`) evitando doble cobertura.<br/>2. Concatena la nueva fecha de inicio inmediatamente después del término formal del contrato precedente.<br/>3. Genera automáticamente la orden de cobro B2B vinculada al plan seleccionado.<br/>4. Actualiza en tiempo real el acceso de solo lectura o activo para los miembros de la empresa.                                                                 | HU13                                              |
| **HU15** | Auditar eventos centrales de plataforma          | **Como** Oficial de Seguridad y Cumplimiento<br/>**Quiero** consultar y filtrar la bitácora histórica de eventos y transacciones administrativas<br/>**Para** garantizar la trazabilidad forense, detectar anomalías y cumplir con estándares de auditoría.                                              | 1. Proporciona filtros reactivos por categoría (`platform.*`, `tenant.*`, `company.*`, `auth.*`), empresa y texto libre.<br/>2. Dispone de un modal de inspección forense que compara los valores previos y nuevos (`old_values` vs `new_values`) en formato JSON legible.<br/>3. Registra con exactitud el identificador del usuario actor, dirección IP y marca temporal del evento.                                                                                                                        | HU01, HU11                                        |
| **HU16** | Gestionar catálogo de planes tarifarios B2B      | **Como** Administrador Económico del Core<br/>**Quiero** crear y configurar planes de suscripción con ciclos de facturación, precios base y módulos incluidos<br/>**Para** estandarizar la oferta comercial del sistema para clientes empresariales.                                                     | 1. Permite configurar ciclos mensual, anual o personalizado en moneda nacional (PEN) o dólares (USD).<br/>2. Establece cupos base sugeridos de usuarios concurrentes y sedes comerciales por plan.<br/>3. Valida la coherencia de los módulos predefinidos mediante el resolvedor de dependencias.<br/>4. Permite activar o archivar planes manteniendo intactas las licencias históricas ya suscritas.                                                                                                       | HU13                                              |
| **HU17** | Registrar cobro de suscripción comercial         | **Como** Responsable de Cobranzas B2B<br/>**Quiero** emitir facturas/órdenes de cobro y asentar pagos por transferencia, tarjeta o billeteras digitales<br/>**Para** controlar la recaudación económica, saldos pendientes y el estado de morosidad de las empresas.                                     | 1. Genera comprobantes B2B correlativos con cálculo de base imponible e IGV (18%).<br/>2. Permite asentar pagos completos o parciales registrando medio de pago (`transfer`, `card`, `yape_plin`, `cash`) y número de operación.<br/>3. Clasifica automáticamente las órdenes en estados `paid`, `pending`, `overdue` y `cancelled`.<br/>4. Impide la anulación de órdenes de cobro con pagos ya conciliados sin autorización explícita.                                                                      | HU13, HU16                                        |
| **HU18** | Visualizar panel de control central              | **Como** Director de Operaciones del Core Administrativo<br/>**Quiero** acceder a un panel ejecutivo consolidado con métricas de recaudación, contratos, infraestructura y alertas<br/>**Para** tomar decisiones estratégicas basadas en el estado en tiempo real de la plataforma multiempresa.         | 1. Muestra tarjetas con Ingreso Mensual Estimado (MRR), Proyección Anual (ARR), Promedio por Empresa y Total Recaudado Histórico.<br/>2. Grafica la distribución porcentual de adopción comercial de los módulos del sistema.<br/>3. Presenta el Centro de Acción Proactivo con alertas de contratos en gracia, vencimientos en ≤ 30 días y facturas vencidas.<br/>4. Discrimina visualmente según el perfil del usuario (panel puro del Core, empresas comerciales o conmutador híbrido).                    | HU11, HU13, HU17                                  |
| **HU19** | Consultar expediente 360° de empresa             | **Como** Analista de Cuentas del Core<br/>**Quiero** abrir una ficha técnica integral de cualquier empresa cliente seleccionada<br/>**Para** revisar en un solo lugar su estado legal, salud económica B2B, contrato vigente y consumo físico de disco PostgreSQL.                                       | 1. Consulta en tiempo real el tamaño físico de la base de datos del tenant en disco mediante `pg_database_size(datname)`.<br/>2. Presenta el resumen financiero con total cobrado histórico (`LTV`), saldo pendiente y las últimas órdenes de facturación.<br/>3. Detalla la lista de módulos habilitados y la ocupación de asientos de usuarios (`usuarios activos / cupo máximo`).<br/>4. Proporciona accesos rápidos para aprovisionar, editar o suspender la cuenta de la empresa.                        | HU11, HU12, HU13, HU17                            |

---

## 2. Tablero KANBAN (Estado Inicial — Pendientes)

Al inicio del Sprint 2, se identificaron y organizaron las siguientes tareas técnicas en el backlog:

- [ ] **TASK-201:** Diseñar e implementar el servicio `PlatformCompanyService` y FormRequests de validación para empresas comerciales en conexión `central`.
- [ ] **TASK-202:** Desarrollar controlador `PlatformProvisioningController` con endpoints para aprovisionamiento, reintento y ejecución de migraciones en caliente.
- [ ] **TASK-203:** Construir interfaz React en `/platform/companies` con buscador reactivo, filtros por estado y modal de infraestructura PostgreSQL.
- [ ] **TASK-204:** Diseñar la migración central para planes tarifarios y facturas B2B (`saas_billing_and_plans_tables.php`).
- [ ] **TASK-205:** Implementar `PlatformLicenseService` con métodos de emisión, renovación sin solapamiento y recálculo automático de `effective_ends_at`.
- [ ] **TASK-206:** Desarrollar el algoritmo de validación de dependencias de módulos en `LicenseResolverService`.
- [ ] **TASK-207:** Construir interfaz de licenciamiento y catálogo de módulos en `/platform/licenses` con modales en cascada.
- [ ] **TASK-208:** Implementar controlador y servicio de facturación B2B `PlatformBillingService` con cálculo de IGV (18%) y registro de pagos.
- [ ] **TASK-209:** Construir interfaz de cobranza y planes tarifarios en `/platform/billing`.
- [ ] **TASK-210:** Implementar vista y filtros forenses de auditoría central en `/platform/audit` con modal `old_values` vs `new_values`.
- [ ] **TASK-211:** Implementar `PlatformDashboardController` con consolidación de métricas financieras (MRR, ARR), estado de BDs y Centro de Acción.
- [ ] **TASK-212:** Desarrollar vista adaptativa en `/dashboard` con conmutador por pestañas para operadores del Core y miembros de empresas.
- [ ] **TASK-213:** Incorporar consulta SQL en lote `pg_database_size` y `pg_size_pretty` en PostgreSQL para monitorear el peso físico de cada tenant.
- [ ] **TASK-214:** Construir el modal "Expediente 360° de Empresa Cliente" en `/platform/companies`.
- [ ] **TASK-215:** Redactar y ejecutar pruebas automatizadas en Pest para empresas, licencias, cobranza, dashboard y expediente 360°.

---

## 3. Incremento del Sprint (Entregables de Software)

### 3.1 Capa de Persistencia y Base de Datos Central (PostgreSQL)

- **Migración Central:** `2026_11_01_000001_create_saas_billing_and_plans_tables.php` creando las tablas `subscription_plans`, `subscription_plan_modules`, `platform_invoices` y `platform_payments`.
- **Semillero Maestro:** `CentralSubscriptionPlanSeeder.php` con planes predefinidos (Emprendedor, Empresarial Pro, Corporativo).
- **Consultas de Sistema:** Integración de la función nativa de PostgreSQL `pg_database_size(datname)` para lectura precisa de bytes ocupados en almacenamiento físico.

### 3.2 Lógica de Negocio y Servicios de Dominio

- [`PlatformCompanyService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Companies/Services/PlatformCompanyService.php): Alta transaccional de empresas con clonación automática de `role_templates` y registro en auditoría.
- [`PlatformLicenseService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Licensing/Services/PlatformLicenseService.php): Gestión integral de contratos, emisión, renovación y truncamiento de período de gracia previo.
- [`LicenseResolverService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Licensing/Services/LicenseResolverService.php): Verificación del grafo acíclico de dependencias entre módulos del sistema comercial.
- [`PlatformBillingService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Licensing/Services/PlatformBillingService.php): Libro mayor de cobranza B2B, conciliación de pagos y control de estados de cobro.
- [`PlatformDashboardController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Http/Controllers/Platform/PlatformDashboardController.php): Consolidación ejecutiva de KPIs sin romper el aislamiento central.

### 3.3 Interfaces de Usuario en React / Inertia v3

- [`resources/js/pages/platform/companies/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/platform/companies/index.tsx): Directorio de empresas con expediente 360°, monitoreo de disco en PostgreSQL y panel de aprovisionamiento.
- [`resources/js/pages/platform/licenses/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/platform/licenses/index.tsx): Gestión de licencias con cálculo interactivo de ocupación de asientos y catálogo de módulos.
- [`resources/js/pages/platform/billing/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/platform/billing/index.tsx): Control de planes tarifarios, órdenes de cobro B2B y registro de recaudación.
- [`resources/js/pages/platform/audit/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/platform/audit/index.tsx): Explorador forense de auditoría con comparador de cambios antes/después.
- [`resources/js/pages/dashboard.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/dashboard.tsx): Panel de control central ejecutivo adaptativo con Centro de Acción Inmediata.

### 3.4 Métricas de Verificación y Calidad

- **Pruebas Automatizadas (Pest):** 45 pruebas aprobadas con 304 aserciones (100% pasando) cubriendo empresas, licencias, facturación, auditoría y panel ejecutivo.
- **Análisis Estático (PHPStan Nivel 7):** 0 errores.
- **Linter Frontend (Biome):** 0 errores y 0 advertencias.
- **Compilación de Producción (Vite Plus):** Totalmente aprobada.

---

## 4. Tablero KANBAN (Estado Final — Terminados)

Al cierre del Sprint 2, el 100% de las tareas técnicas planificadas fueron verificadas y pasaron a estado "TERMINADO":

- [x] **TASK-201:** `PlatformCompanyService` y FormRequests de validación para empresas comerciales en conexión central.
- [x] **TASK-202:** `PlatformProvisioningController` con aprovisionamiento, reintento y ejecución de migraciones en UI.
- [x] **TASK-203:** Interfaz React en `/platform/companies` con buscador reactivo, filtros y modal de infraestructura PostgreSQL.
- [x] **TASK-204:** Migración central para planes tarifarios y facturas B2B (`saas_billing_and_plans_tables.php`).
- [x] **TASK-205:** `PlatformLicenseService` con emisión, renovación y recálculo automático de `effective_ends_at`.
- [x] **TASK-206:** Algoritmo de validación de dependencias de módulos en `LicenseResolverService`.
- [x] **TASK-207:** Interfaz de licenciamiento y catálogo de módulos en `/platform/licenses` con modales en cascada.
- [x] **TASK-208:** Servicio `PlatformBillingService` con cálculo de IGV (18%) y registro de pagos.
- [x] **TASK-209:** Interfaz de cobranza y planes tarifarios en `/platform/billing`.
- [x] **TASK-210:** Vista y filtros forenses de auditoría central en `/platform/audit` con modal de comparación de diferencias.
- [x] **TASK-211:** `PlatformDashboardController` con métricas financieras (MRR, ARR), estado de BDs y Centro de Acción.
- [x] **TASK-212:** Vista adaptativa en `/dashboard` con conmutador para operadores del Core y miembros de empresas.
- [x] **TASK-213:** Consulta SQL en lote `pg_database_size` para monitorear el almacenamiento físico de cada tenant en disco.
- [x] **TASK-214:** Modal "Expediente 360° de Empresa Cliente" en `/platform/companies`.
- [x] **TASK-215:** Pruebas automatizadas en Pest aprobadas al 100% con 0 fallos.
