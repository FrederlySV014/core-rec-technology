# Fase 19: Centro de Mando Comercial (`workspace.tsx`) y Métricas Operativas

## 1. Resumen de Arquitectura y Alcance

La **Fase 19** consolida el panel principal de operaciones de cada empresa cliente en el **Sistema de Gestión Comercial Multiempresa** (`/app/{company:slug}`), unificando en una sola pantalla los indicadores clave de negocio, alertas operativas y un hub de accesos directos:

- **Panel de KPIs en Tiempo Real:** Métricas cuantitativas y monetarias que reflejan el estado del negocio al instante (Ventas de Hoy, Facturación del Mes, Inventario Valorado a costo y Alertas de Stock Crítico).
- **Aislamiento Estricto de Conexión:** Conexión dinámica bajo demanda a la base de datos PostgreSQL de la empresa con desconexión y purga inmediata en el bloque `finally`, garantizando que ninguna conexión tenant quede retenida tras procesar la petición.
- **Tolerancia a Bases No Aprovisionadas:** Si la empresa está en estado `Pending` de aprovisionamiento, el panel renderiza de forma elegante y amigable con métricas en cero y una advertencia contextual, sin arrojar errores de base de datos.
- **Top 5 Alertas de Existencias Críticas:** Identificación visual de productos agotados o con saldo menor al stock de seguridad para reposición inmediata.
- **Top 5 Ventas Recientes en Mostrador:** Historial de las transacciones más recientes emitidas en el terminal POS.
- **Hub de Operaciones Rápidas con Matriz de Permisos:** Accesos directos condicionados a los permisos del usuario activo (`can_create_sale`, `can_adjust_stock`, `can_manage_products`, `can_manage_customers`, `can_manage_members`).

---

## 2. Decisiones de Diseño y Controlador Especializado

### 2.1 Controlador `CompanyWorkspaceController`

Ubicación: [`app/Modules/Companies/Http/Controllers/CompanyWorkspaceController.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Companies/Http/Controllers/CompanyWorkspaceController.php)

- **Evaluación del Estado Técnico:**
    ```php
    $isProvisioned = $effectiveCompany->technical_provisioning_status === ProvisioningStatus::Ready
        && $effectiveCompany->databaseConnection !== null;
    ```
- **Conexión Efímera y Desconexión Garantizada:**
    ```php
    if ($isProvisioned) {
        try {
            if (! $this->tenantConnectionManager->hasActiveTenant() || $this->tenantConnectionManager->getActiveCompany()?->id !== $effectiveCompany->id) {
                $this->tenantConnectionManager->connect($effectiveCompany);
            }
            // Cálculo de métricas sobre modelos tenant:
            // SalesOrder, ProductStock, Product, Warehouse, Customer
        } catch (Throwable) {
            // Fallback seguro ante bases en inicialización
        } finally {
            $this->tenantConnectionManager->disconnect();
        }
    }
    ```
    La llamada a `$this->tenantConnectionManager->disconnect()` ejecuta internamente `DB::purge('tenant')`, asegurando que rutas centrales o inspecciones posteriores encuentren la conexión totalmente cerrada y libre de fugas de memoria.

### 2.2 Rutas y Permisos

- Ruta registrada en [`routes/web.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/routes/web.php):
    ```php
    Route::prefix('app/{company:slug}')->middleware(['company.context', 'privileged.2fa:company'])->group(function () {
        Route::get('/', [CompanyWorkspaceController::class, 'index'])->name('company.workspace');
    });
    ```
    Al estar protegida por `company.context` y `privileged.2fa:company`, se valida la membresía activa del usuario, la validez de la empresa y la autenticación de dos factores en caso de titulares o administradores.

---

## 3. Experiencia de Usuario en Frontend (React / Inertia v3)

En [`resources/js/pages/company/workspace.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/workspace.tsx):

1. **Banners de Advertencia Proactiva:**
    - Aviso de Base de Datos en Proceso: Informa cuando la infraestructura PostgreSQL aún no está provisionada.
    - Período de Gracia de Licencia: Alerta de fecha límite cuando el contrato comercial está en días de gracia.
2. **Cuatro Tarjetas Principales de KPIs:**
    - _Ventas de Hoy:_ Importe facturado en el día en Soles (S/) y cantidad de transacciones.
    - _Facturación del Mes:_ Total recaudado en el mes en curso y total histórico de órdenes.
    - _Inventario Valorado:_ Sumatoria de $\text{stock} \times \text{costo}$ y unidades físicas totales.
    - _Alertas de Stock:_ Cantidad de productos en nivel crítico o con stock en cero.
3. **Hub de Accesos Rápidos:** 6 botones interactivos condicionados por permisos:
    - _Nueva Venta (POS)_: Redirige a `/app/{company:slug}/sales` (pestaña POS).
    - _Ajustar Inventario_: Redirige a `/app/{company:slug}/inventory`.
    - _Catálogo de Productos_: Redirige a `/app/{company:slug}/catalog`.
    - _Directorio de Clientes_: Redirige a `/app/{company:slug}/customers`.
    - _Sedes y Almacenes_: Redirige a `/app/{company:slug}/inventory` (pestaña almacenes).
    - _Equipo y Miembros_: Redirige a `/app/{company:slug}/members`.
4. **Paneles Operativos a Dos Columnas:**
    - _Columna Izquierda (Alertas Críticas):_ Listado de productos que requieren reposición inmediata con badge de agotado o stock bajo y botón para ajustar inventario.
    - _Columna Derecha (Últimas Ventas):_ Feed con las últimas 5 ventas emitidas, cliente, sede, monto, badge con medio de pago y botón para abrir el terminal POS.
5. **Ficha Técnica de Licencia y Seguridad:** Resumen del contrato comercial activo, límite de usuarios, roles del usuario y credenciales 2FA.

---

## 4. Verificación y Pruebas Automatizadas

- **Suite de Pruebas Pest ([`CompanyWorkspaceTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/CompanyWorkspaceTest.php)):**
    - Caso 1: Empresa aprovisionada con base de datos lista, cálculo en vivo de ventas, stock valorizado, alertas y aserciones de Inertia.
    - Caso 2: Empresa no aprovisionada con degradación elegante y entrega de métricas en cero sin excepciones.
- **Verificación de Aislamiento ([`TenantConnectionContextTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/TenantConnectionContextTest.php)):**
    - 14 pruebas pasando al 100%, ratificando que tras visitar el workspace, la conexión `'tenant'` se encuentra purgada y ausente de `DB::getConnections()`.
- **Estándares de Calidad:**
    - PHPStan Nivel 7: 0 errores.
    - Biome: 0 errores y 0 advertencias en 76 archivos.
    - TypeScript `tsc --noEmit`: 0 errores.
    - Laravel Pint: Formato limpio.
    - Vite Plus: Compilación de producción exitosa en 20s.
