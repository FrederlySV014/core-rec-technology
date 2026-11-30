# Fase 25: API REST de Integración Tienda Virtual (`storefront_api`) e Integración Transversal IAM

## 1. Resumen de Arquitectura y Alcance

La **Fase 25** (Sprint 7) implementa la capa de integración REST de **REC Technology CORE** para que cada empresa conecte su propia tienda virtual externa e independiente (sin incluir vistas públicas de ecommerce, carrito ni checkout dentro del CORE):

- **Autenticación y Aislamiento (`AuthenticateStorefrontApiKey`):**
    - Llaves API por empresa almacenadas en `central.storefront_api_keys` con hash SHA-256 (`key_hash`) y prefijo visible (`key_prefix`).
    - Verifica estado activo de la llave y empresa, aprovisionamiento `Ready`, licencia vigente con módulo `storefront_api`, y modo _read-only_ durante periodo de gracia (bloqueando mutaciones `POST` con HTTP 403).
    - Abre conexión tenant aislada vía `TenantConnectionManager::connect()` y garantiza purga/desconexión en `terminate()`.
- **Endpoints REST (`routes/api.php` bajo `/api/v1/storefront`):**
    - `GET /products` y `GET /products/{sku}`: catálogo activo, precios efectivos por lista y existencias disponibles.
    - `GET /stock`: consulta rápida de existencias por SKUs y almacén.
    - `POST /orders`: recepción **idempotente** de pedidos online (`external_reference` único parcial en `sales_orders`), creación/actualización de cliente, descuento atómico de stock y registro `source_channel = 'storefront_api'`.
    - `GET /orders/{externalReference}`: estado del pedido online y comprobante electrónico asociado.
- **Gestión Interna de Credenciales:** `/app/{company:slug}/integrations/storefront` protegido por `storefront.api.manage`, con enlace **API Tienda Virtual** en `AppSidebar`.
- **Integración Transversal IAM:** [`RoleTemplateSyncService`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Access/Services/RoleTemplateSyncService.php) y comando `php artisan iam:sync-role-templates` para propagar de forma idempotente nuevos permisos de `role_templates` hacia `company_roles` de empresas existentes.
