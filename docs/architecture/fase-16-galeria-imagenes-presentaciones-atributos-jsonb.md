# Fase 16: Galería de Imágenes, Presentaciones de Empaque y Atributos Dinámicos JSONB

## 1. Resumen de Arquitectura y Alcance

La **Fase 16** completa la adaptabilidad del catálogo del **Sistema de Gestión Comercial** ante cualquier tipo de comercio, integrando tres pilares de flexibilidad comercial y física:

- **Galería Multimedia de Productos (`product_images`):** Almacenamiento seguro y particionado por empresa de imágenes de producto, con soporte para designación de portada principal (`is_primary`) y limpieza física en disco.
- **Presentaciones Alternativas de Empaque (`product_presentations`):** Permite comercializar un mismo producto en diferentes formatos (ej. _Unidad_, _Caja x 24_, _Pack x 6_, _Fardo x 100_), con su respectivo factor de conversión a la unidad de medida base, código de barras propio y precio unitario alternativo.
- **Atributos Dinámicos Flexibles (`attributes` JSONB):** Columna estructurada en PostgreSQL optimizada mediante un índice invertido `GIN` (`idx_products_attributes`), permitiendo almacenar características técnicas sin alterar el esquema físico de la base de datos (ej. voltaje, procesador y memoria para tecnología; talla, color y tela para indumentaria; peso, sabor y fecha de vencimiento para alimentos).

---

## 2. Decisiones de Diseño y Esquema de Base de Datos

### 2.1 Esquema de Base de Datos Comercial (PostgreSQL Tenant)

Migración: `database/migrations/tenant/2026_11_01_000007_create_product_images_presentations_and_attributes.php`

1. **Tabla `product_images` (Galería Multimedia):**

    ```sql
    CREATE TABLE product_images (
        id BIGSERIAL PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        file_path VARCHAR(500) NOT NULL,
        is_primary BOOLEAN NOT NULL DEFAULT false,
        sort_order INT NOT NULL DEFAULT 0,
        alt_text VARCHAR(255) NULL,
        mime_type VARCHAR(100) NULL,
        size_bytes BIGINT NULL,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE INDEX idx_product_images_product_id ON product_images (product_id);
    ```

2. **Tabla `product_presentations` (Presentaciones de Empaque):**

    ```sql
    CREATE TABLE product_presentations (
        id BIGSERIAL PRIMARY KEY,
        product_id BIGINT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        unit_of_measure_id BIGINT NOT NULL REFERENCES units_of_measure(id) ON DELETE RESTRICT,
        conversion_factor NUMERIC(12, 4) NOT NULL DEFAULT 1.0000,
        barcode VARCHAR(100) NULL,
        unit_price NUMERIC(14, 4) NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE INDEX idx_product_presentations_product_id ON product_presentations (product_id);
    ```

3. **Columna de Atributos JSONB en `products`:**
    ```sql
    ALTER TABLE products ADD COLUMN attributes JSONB NULL;
    CREATE INDEX idx_products_attributes ON products USING GIN (attributes);
    ```

### 2.2 Privilegios DML en Aprovisionamiento

En `TenantProvisioningService.php`:

- Se incorporaron `'product_images'` y `'product_presentations'` al listado `$erpTables`, otorgando privilegios DML automáticos y acceso a secuencias para el usuario de base de datos de la empresa.

---

## 3. Servicios Especializados y Modelos

### 3.1 Servicio Multimedia Aislado (`ProductMediaService`)

Ubicación: [`app/Modules/Catalog/Services/ProductMediaService.php`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Services/ProductMediaService.php)

- **Particionamiento Aislado en Disco:** Las imágenes se almacenan en el disco público bajo la estructura estricta `companies/{company_id}/products/{product_id}/{hash}.{ext}`, asegurando que ningún tenant acceda ni sobreescriba recursos de otra empresa.
- **Gestión de Portada:** Al marcar una imagen como principal mediante `markAsPrimary()`, se asegura atómicamente que las demás imágenes del mismo producto pasen a `is_primary = false`.
- **Limpieza en Cascada:** Al eliminar una imagen individual o el producto completo, el servicio elimina los archivos binarios de disco, evitando el almacenamiento huérfano.

### 3.2 Modelos Eloquent

- **`ProductImage`:** `TenantModel` con accessor `$image->url` que genera la URL pública de visualización.
- **`ProductPresentation`:** `TenantModel` con método `getEffectivePrice(?float $baseUnitPrice)` para calcular precios proporcionales o personalizados.
- **`Product`:** Cast nativo `'attributes' => 'array'`, relaciones `images()`, `primaryImage()`, `presentations()` y accessor `primary_image_url`.

---

## 4. Controladores e Interfaz de Usuario

- **`ProductImageController`:** Carga de imágenes con validación de tipo MIME y tamaño (`POST /catalog/products/{product}/images`), designación de portada y borrado seguro con eliminación física.
- **`ProductPresentationController`:** Mantenimiento de empaques alternativos (`POST /catalog/products/{product}/presentations`, `PUT`, `DELETE`).
- **Vista React ([`catalog/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/catalog/index.tsx)):**
    - Miniatura de portada en la tabla principal con fallback visual.
    - Badges informativos con el conteo de presentaciones registradas y etiquetas de atributos dinámicos clave-valor.
    - Modal multimedia para previsualizar, subir imágenes y designar la fotografía principal.
    - Gestor de presentaciones y editor de atributos dinámicos dentro del formulario de producto.

---

## 5. Verificación y Pruebas Automatizadas

- **Suite Pest:** Pruebas automatizadas de persistencia JSONB, consultas GIN, creación de empaques y subida/borrado de imágenes con 100% de éxito.
- **Aprobaciones:** PHPStan Nivel 7 (0 errores), Biome linter/formatter y compilación de producción con Vite Plus.
