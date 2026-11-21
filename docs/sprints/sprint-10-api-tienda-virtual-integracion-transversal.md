# Sprint 10: API REST de Integración Tienda Virtual e Integración Transversal

## 1. Objetivo del Sprint

Exponer la API REST oficial del módulo `storefront_api` para sincronización de productos, precios, existencias y recepción idempotente de pedidos desde tiendas virtuales externas, y consolidar la integración transversal con empresas, roles/permisos e interacción entre módulos (`purchases → inventory → storefront_api → sales → sunat_billing`).

---

### Historias de Usuario (HU)

| ID | Título | Criterios de Aceptación |
| :--- | :--- | :--- |
| **HU48** | Gestionar credenciales API por empresa | 1. Genera tokens API con hash SHA-256 en `storefront_api_keys` mostrando el secreto una sola vez.<br/>2. Permite configurar almacén y lista de precios por defecto y revocar/suspender llaves. |
| **HU49** | Exponer API REST de catálogo, precios, stock y pedidos idempotentes | 1. Expone `/api/v1/storefront/products`, `/products/{sku}`, `/stock`, `POST /orders` y `GET /orders/{externalReference}`.<br/>2. Garantiza idempotencia por `external_reference` evitando duplicar pedidos ni descontar stock dos veces.<br/>3. Bloquea tokens inválidos (401), módulos no licenciados (403) y mutaciones en periodo de gracia (403). |
| **HU50** | Sincronizar plantillas de permisos y validar operación entre módulos | 1. `php artisan iam:sync-role-templates` propaga nuevos permisos de `role_templates` sin eliminar permisos personalizados.<br/>2. Pruebas *cross-module* acreditan flujo completo de compra, sincronización API, pedido online, facturación y consistencia de Kardex. |

---

## 2. Tablero KANBAN

- [x] **TASK-1001:** Crear migración central `storefront_api_keys` y migración tenant `source_channel`/`external_reference` en `sales_orders`.
- [x] **TASK-1002:** Implementar middleware `AuthenticateStorefrontApiKey` (`TerminableMiddleware`) y registrar `routes/api.php` en `bootstrap/app.php`.
- [x] **TASK-1003:** Desarrollar `StorefrontOrderService`, `StorefrontApiController` y `StorefrontIntegrationController`.
- [x] **TASK-1004:** Construir vista interna `resources/js/pages/company/integrations/storefront.tsx` y enlace en `AppSidebar`.
- [x] **TASK-1005:** Implementar `RoleTemplateSyncService` y comando `iam:sync-role-templates`.
- [x] **TASK-1006:** Redactar pruebas *cross-module* en `StorefrontApiIntegrationTest.php` y validar calidad (PHPStan Nivel 7, Pint, TypeScript, Vite Plus).
