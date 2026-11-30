# Fase 15: Motor de Listas de Precios, Escalas por Cantidad y Régimen Fiscal SUNAT

## 1. Resumen de Arquitectura y Alcance

La **Fase 15** dota al **Sistema de Gestión Comercial Multiempresa** de un motor económico robusto, capaz de gestionar políticas comerciales diferenciadas y cumplir con la normativa tributaria peruana (SUNAT):

- **Listas de Precios Múltiples (`price_lists`):** Soporte para listas Mayorista, Minorista, Distribuidor o Promocional, con definición de moneda (`PEN` o `USD`) y designación de lista predeterminada.
- **Escalas de Descuento por Volumen (`product_prices`):** Definición de tramos escalonados según cantidad mínima adquirida (`min_quantity`), permitiendo a las empresas premiar compras al por mayor de manera automática.
- **Clasificación Tributaria SUNAT (`TaxClassification`):** Soporte oficial para productos Gravados con IGV (18%), Exonerados e Inafectos, con códigos UBL para facturación electrónica (Código de Tributo 1000 - IGV).
- **Tipología de Ítems (`ItemType`):** Distinción explícita entre productos físicos estandarizados y servicios intangibles.
- **Cálculo Tributario y Desglose Financiero:** Algoritmo centralizado que determina con precisión de 4 decimales la base imponible y el monto del impuesto, soportando precios con IGV incluido o sin él.

---

## 2. Decisiones de Diseño y Esquema de Base de Datos

### 2.1 Esquema de Base de Datos Comercial (PostgreSQL Tenant)

Migración: `database/migrations/tenant/2026_11_01_000006_create_price_lists_and_product_prices_tables.php`

1. **Tabla `price_lists` (Listas de Precios):**

    ```sql
    CREATE TABLE price_lists (
        id BIGSERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        code VARCHAR(50) NOT NULL,
        currency_code VARCHAR(3) NOT NULL DEFAULT 'PEN',
        is_default BOOLEAN NOT NULL DEFAULT false,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE UNIQUE INDEX idx_price_lists_code_unique ON price_lists (code);
    ```

2. **Tabla `product_prices` (Precios y Escalas por Cantidad):**

    ```sql
    CREATE TABLE product_prices (
        id BIGSERIAL PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        price_list_id BIGINT NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
        price NUMERIC(14, 4) NOT NULL,
        min_quantity NUMERIC(12, 4) NOT NULL DEFAULT 1.0000,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE UNIQUE INDEX idx_product_prices_unique ON product_prices (product_id, price_list_id, min_quantity);
    ```

3. **Ampliación de la Tabla `products`:**
    ```sql
    ALTER TABLE products
        ADD COLUMN item_type VARCHAR(20) NOT NULL DEFAULT 'standard',
        ADD COLUMN tax_classification VARCHAR(30) NOT NULL DEFAULT 'taxable_18',
        ADD COLUMN cost_price NUMERIC(14, 4) NULL,
        ADD COLUMN is_tax_included BOOLEAN NOT NULL DEFAULT true;
    ```

### 2.2 Privilegios en Base Central y Base Comercial

- **Migración Central:** `database/migrations/2026_11_01_000003_add_price_permissions_to_central.php` incorporó el permiso granular `inventory.prices.manage` asignado a plantillas estándar de administración.
- **TenantProvisioningService:** Adición de `'price_lists'` y `'product_prices'` al catálogo de tablas comerciales con privilegios DML automáticos.

---

## 3. Lógica de Dominio y Enums Especializados

### 3.1 Enums de Dominio

- **`ItemType`:** Define `Standard` (bien físico inventariable) y `Service` (servicio intangible).
- **`TaxClassification`:**
    - `Taxable18`: Gravado con Impuesto General a las Ventas (18%). Código SUNAT `10`, Código de Tributo `1000`, Nombre `IGV`.
    - `Exempt`: Exonerado de IGV (Apéndice I y II de la Ley del IGV). Código SUNAT `20`, Código de Tributo `9997`.
    - `Unaffected`: Inafecto del IGV. Código SUNAT `30`, Código de Tributo `9998`.

### 3.2 Métodos del Modelo `Product`

- **`getEffectivePrice(PriceList $priceList, float $quantity = 1.0): ?float`:** Evalúa todas las escalas registradas para la lista de precios indicada y retorna el precio unitario correspondiente al tramo mayor que cumpla `min_quantity <= $quantity`.
- **`calculateTaxBreakdown(float $unitPrice, float $quantity = 1.0): array`:** Desglosa el importe en `subtotal` (base imponible), `tax_amount` (IGV) y `total_amount`, considerando la configuración `is_tax_included` del producto.

---

## 4. Controladores e Interfaz de Usuario

- **`PriceListController`:** Administración de listas de precios con cambio idempotente de lista predeterminada (`POST /catalog/price-lists/{priceList}/set-default`), cambio de estado y borrado restringido si existen precios vinculados.
- **`ProductController` / `ProductCatalogController`:** Sincronización atómica de escalas de precios al guardar un producto, y envío de listas activas hacia el frontend.
- **Frontend ([`catalog/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/catalog/index.tsx)):**
    - Pestaña dedicada **Listas de Precios** con resumen de moneda, estado y selector de predeterminada.
    - Formulario de producto enriquecido con selector tributario SUNAT, costo referencial y tabla interactiva para agregar tramos escalonados por volumen.

---

## 5. Verificación y Pruebas Automatizadas

- **Pruebas en Pest:** Pruebas de escalas por volumen, resolución de precio efectivo y cálculo de IGV con 100% de éxito en [`tests/Feature/Tenant/ProductCatalogTest.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/tests/Feature/Tenant/ProductCatalogTest.php).
- **Cero Errores:** Verificado con PHPStan Nivel 7, Pint y TypeScript.
