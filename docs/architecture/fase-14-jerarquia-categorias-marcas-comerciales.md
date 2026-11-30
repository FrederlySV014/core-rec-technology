# Fase 14: Jerarquía de Categorías Multiescala y Catálogo de Marcas Comerciales

## 1. Resumen de Arquitectura y Alcance

La **Fase 14** expande las capacidades del **Sistema de Gestión Comercial Multiempresa** dentro de la base de datos PostgreSQL aislada de cada empresa cliente (`rec_tenant_{company_id}`), dotando al catálogo de productos de una estructura clasificatoria flexible y adaptable a diversos sectores industriales (tecnología, retail, abarrotes, farmacia, textil, etc.):

- **Categorías Jerárquicas Recursivas:** Soporte para árboles de categorías y subcategorías de profundidad arbitraria mediante autorreferencia (`parent_id`) en PostgreSQL.
- **Ruta Completa Automática (`full_path`):** Cálculo determinista de la ruta de navegación (ej. `"Cómputo > Almacenamiento > Discos Sólidos SSD"`).
- **Catálogo Independiente de Marcas (`brands`):** Entidad comercial de primer orden con nombre, slug, estado y conteo de productos asociados.
- **Asociación en Productos (`products`):** Vinculación relacional opcional con clave foránea `brand_id`.
- **Integridad Referencial y Restricciones de Borrado:** Protección contra eliminación de categorías que contengan subcategorías hijas o productos asignados, y marcas con productos vinculados.

---

## 2. Decisiones de Diseño y Esquema de Base de Datos

### 2.1 Esquema de Base de Datos Comercial (PostgreSQL Tenant)

Migración: `database/migrations/tenant/2026_11_01_000005_create_brands_table_and_enhance_categories_and_products.php`

1. **Tabla `brands` (Marcas Comerciales):**

    ```sql
    CREATE TABLE brands (
        id BIGSERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(255) NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMP(0) WITHOUT TIME ZONE NULL,
        updated_at TIMESTAMP(0) WITHOUT TIME ZONE NULL
    );
    CREATE UNIQUE INDEX idx_brands_slug_unique ON brands (slug);
    ```

2. **Extensión de la Tabla `categories`:**

    ```sql
    ALTER TABLE categories
        ADD COLUMN parent_id BIGINT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        ADD COLUMN sort_order INT NOT NULL DEFAULT 0;
    CREATE INDEX idx_categories_parent_id ON categories (parent_id);
    ```

3. **Extensión de la Tabla `products`:**
    ```sql
    ALTER TABLE products
        ADD COLUMN brand_id BIGINT NULL REFERENCES brands(id) ON DELETE SET NULL;
    CREATE INDEX idx_products_brand_id ON products (brand_id);
    ```

### 2.2 Privilegios Mínimos DML en Aprovisionamiento

En `TenantProvisioningService.php`:

- Se incorporó `'brands'` al arreglo de tablas comerciales maestras (`$erpTables`).
- Se otorgan privilegios explícitos `SELECT, INSERT, UPDATE, DELETE` al usuario de aplicación `rec_app_{company_id}` sobre `brands` y `USAGE, SELECT, UPDATE` sobre su secuencia `brands_id_seq`.

---

## 3. Capa de Modelos y Lógica de Dominio

### 3.1 Modelo `Brand` ([Brand.php](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Models/Brand.php))

- Hereda de `TenantModel` para garantizar el enlace inmutable a la base comercial activa.
- Relación `hasMany(Product::class)` para consultar el catálogo de productos vinculados.

### 3.2 Modelo `Category` ([Category.php](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/app/Modules/Catalog/Models/Category.php))

- Relaciones autorreferenciales:
    - `belongsTo(Category::class, 'parent_id')`: Categoría padre inmediata.
    - `hasMany(Category::class, 'parent_id')`: Subcategorías directas ordenadas por `sort_order` ascendente.
    - `ancestors()` y `descendants()`: Navegación recursiva en el árbol de clasificación.
- Atributo virtual `full_path`: Construye recursivamente la cadena de ancestros separada por `' > '`.
- Relación `hasMany(Product::class)` con protección de borrado si existen productos dependientes.

---

## 4. Controladores y Form Requests

- **`BrandController`:** CRUD completo con validación de unicidad de nombre y slug en la base comercial activa, cambio de estado activo/inactivo (`PATCH /catalog/brands/{brand}/status`) y borrado seguro con verificación de productos vinculados.
- **`CategoryController`:** Enriquecido con soporte para `parent_id` (impidiendo ciclos donde una categoría sea padre de sí misma o de sus descendientes) y ordenamiento numérico.
- **`ProductCatalogController` y `ProductController`:** Carga optimizada de marcas activas y árbol de categorías estructurado para los selectores del frontend.

---

## 5. Experiencia de Usuario en Frontend (React / Inertia v3)

En [`resources/js/pages/company/catalog/index.tsx`](file:///c:/Users/Lenovo/Documents/projects/Rec%20Technology/core-rec-technology/resources/js/pages/company/catalog/index.tsx):

- **Pestaña Categorías:** Visualización en árbol jerárquico con sangría visual e indicadores de profundidad de nivel.
- **Pestaña Marcas:** Directorio interactivo de marcas con buscador reactivo, filtro por estado e indicadores de volumen de productos asociados.
- **Formulario de Producto:** Selector en cascada con ruta completa de categoría (`full_path`) y selector de marca con autocompletado.

---

## 6. Verificación Automatizada

- **Pest Framework:** Pruebas unitarias y de integración en `tests/Feature/Tenant/ProductCatalogTest.php`.
- **Aislamiento Multiempresa:** Se verificó que las marcas y categorías creadas por una empresa son completamente invisibles para otras empresas.
- **Nivel de Calidad:** PHPStan Nivel 7 sin errores, Biome sin advertencias y formateo estricto con Pint.
