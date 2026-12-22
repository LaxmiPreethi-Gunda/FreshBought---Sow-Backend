# Products and public catalog

The products module manages products, their variants, and preparation options,
and exposes a read-only public catalog for the storefront. It uses the existing
`products`, `variants`, and `prep_options` tables from
`src/database/sql_quries/03_products.sql`.

## Database changes

One idempotent migration adds `products.updated_at` and catalog lookup indexes:

```text
src/database/sql_quries/migrations/20261221_products_updated_at_and_indexes.sql
```

It adds:

- `products.updated_at` (backfilled from `created_at`)
- `idx_products_is_available`
- `idx_products_attributes_category` on `(attributes->>'category')`
- `idx_variants_product_id`
- `idx_prep_options_product_id`

The same changes are reflected in `03_products.sql` and
`all_schemas_in_one.sql` for fresh databases.

## Product attributes

Display and merchandising fields are stored in the `products.attributes` JSONB
column using this strict shape:

```json
{
  "category": "Fresh Fish",
  "image_url": "https://example.com/salmon.jpg",
  "image_alt": "Atlantic salmon fillet",
  "tag": "MARKET FRESH",
  "origin": "ATLANTIC · SKIN-ON",
  "featured": true,
  "min_order_quantity": 0.5,
  "max_order_quantity": 10
}
```

- `category` is required (2–100 characters).
- `image_url` must be a valid URL up to 2048 characters. The API stores URLs
  only; file upload/storage is not implemented.
- `image_alt`, `tag`, `origin`, `featured`, `min_order_quantity`, and
  `max_order_quantity` are optional.
- `min_order_quantity` and `max_order_quantity` must be positive, and
  `min_order_quantity <= max_order_quantity` when both are supplied.
- Unknown attribute keys are rejected with `400`.
- On `PATCH /products/{id}`, sending `attributes` replaces the full attributes
  object.

## Permissions

Public catalog routes are anonymous (`@AllowAnonymous()`). Management routes use
`RbacGuard` and the existing `products` permissions from `rbac.sql`:

| Role     | Product permissions                                                      |
| -------- | ------------------------------------------------------------------------ |
| customer | none (uses public catalog routes)                                        |
| staff    | `products:read`, `products:create`, `products:update`                    |
| admin    | `products:read`, `products:create`, `products:update`, `products:delete` |

## Public catalog endpoints

No authentication is required. Only products with `is_available = true` are
returned. Children with `is_available = false` are omitted from public detail
responses.

### List products

```http
GET /public/products?q=salmon&category=Fresh%20Fish&species=Salmon&pricing_basis=per_kg&sort=price_low&limit=20&offset=0
```

Query parameters (all optional, unknown parameters return `400`):

| Parameter       | Values / type                                                              | Default  |
| --------------- | -------------------------------------------------------------------------- | -------- |
| `q`             | Search in name, description, SKU, species, and category (case-insensitive) | none     |
| `category`      | Exact category match from `attributes.category`                            | all      |
| `species`       | Case-insensitive exact species match                                       | all      |
| `pricing_basis` | `per_kg`, `per_unit`, `fixed`                                              | all      |
| `sort`          | `name`, `price_low`, `price_high`, `newest`                                | `newest` |
| `limit`         | Integer 1–100                                                              | `20`     |
| `offset`        | Integer ≥ 0                                                                | `0`      |

Response:

```json
{
  "items": [
    {
      "product_id": "...",
      "product_name": "Atlantic Salmon",
      "description": "Fresh Atlantic salmon fillet.",
      "sku": "SAL-001",
      "species": "Salmon",
      "unit": "kg",
      "weight_step": 0.5,
      "pricing_basis": "per_kg",
      "base_price": 28.99,
      "attributes": {
        "category": "Fresh Fish",
        "image_url": "https://example.com/salmon.jpg",
        "origin": "Atlantic"
      },
      "is_available": true,
      "created_at": "...",
      "updated_at": "...",
      "price_from": 27.99,
      "variant_count": 1,
      "prep_option_count": 1
    }
  ],
  "total": 1,
  "limit": 20,
  "offset": 0
}
```

`price_from` is the lowest effective price among available variants, or
`base_price` when there are no available variants. `variant_count` and
`prep_option_count` count available children on public routes.

### List categories

```http
GET /public/products/categories
```

Returns distinct non-empty categories from available products, sorted
alphabetically:

```json
{
  "categories": ["Fresh Fish", "Shellfish"]
}
```

### Get product detail

```http
GET /public/products/{productId}
```

Returns the product fields above plus `variants` and `prep_options` (available
children only), each sorted by name. Returns `404` when the product is missing
or unavailable.

```json
{
  "product_id": "...",
  "product_name": "Atlantic Salmon",
  "base_price": 28.99,
  "price_from": 27.99,
  "variants": [
    {
      "variant_id": "...",
      "product_id": "...",
      "variant_name": "Whole",
      "sku": "SAL-001-W",
      "price_adjustment": -1,
      "weight": 1,
      "is_available": true,
      "price": 27.99
    }
  ],
  "prep_options": [
    {
      "prep_option_id": "...",
      "product_id": "...",
      "option_name": "Cleaned",
      "description": "Cleaned and gutted.",
      "preparation_fee": 2.5,
      "is_available": true
    }
  ]
}
```

Variant `price` is `base_price + price_adjustment`. Preparation fees are
returned as stored; whether a fee is flat per line or per unit is left to the
cart/quote module.

## Management endpoints

All routes below require authentication and `RbacGuard`.

### Products

| Method   | Route            | Permission        | Notes                                     |
| -------- | ---------------- | ----------------- | ----------------------------------------- |
| `POST`   | `/products`      | `products:create` | Creates a product; returns the summary    |
| `GET`    | `/products`      | `products:read`   | Lists all products, including unavailable |
| `GET`    | `/products/{id}` | `products:read`   | Returns product detail with all children  |
| `PATCH`  | `/products/{id}` | `products:update` | Partial update; at least one field        |
| `DELETE` | `/products/{id}` | `products:delete` | Hard delete only when unreferenced        |

Create payload:

```json
{
  "product_name": "Atlantic Salmon",
  "description": "Fresh Atlantic salmon fillet.",
  "sku": "SAL-001",
  "species": "Salmon",
  "unit": "kg",
  "weight_step": 0.5,
  "pricing_basis": "per_kg",
  "base_price": 28.99,
  "attributes": {
    "category": "Fresh Fish",
    "image_url": "https://example.com/salmon.jpg",
    "origin": "Atlantic"
  },
  "is_available": true
}
```

Validation:

- `product_name`: 3–150 characters.
- `sku`: 1–50 characters, globally unique across products.
- `unit`: 1–30 characters.
- `description`: 1–5000 characters or `null`.
- `species`: 1–100 characters or `null`.
- `weight_step`: positive number or `null`.
- `pricing_basis`: `per_kg`, `per_unit`, or `fixed`.
- `base_price`: number ≥ 0.
- `is_available`: boolean, defaults to `true`.

Admin list supports the same `q`, `category`, `species`, `pricing_basis`,
`sort`, `limit`, and `offset` parameters as the public list, plus
`is_available=true|false`. Results include unavailable products and all
children counts.

Update rules:

- At least one field is required; unknown fields return `400`.
- `base_price` is rejected with `400` if it would make any existing variant
  price negative.
- Duplicate product SKU returns `409`.

Delete rules:

- Deleting a product cascades its variants and prep options.
- If carts, orders, lots, purchase orders, inventory movements, or
  reservations reference the product, deletion returns `409`. Set
  `is_available = false` instead.
- Response: `{ "success": true, "product_id": "..." }`.

### Variants

| Method   | Route                                 | Permission        |
| -------- | ------------------------------------- | ----------------- |
| `POST`   | `/products/{id}/variants`             | `products:create` |
| `PATCH`  | `/products/{id}/variants/{variantId}` | `products:update` |
| `DELETE` | `/products/{id}/variants/{variantId}` | `products:update` |

Create payload:

```json
{
  "variant_name": "Whole",
  "sku": "SAL-001-W",
  "price_adjustment": -1,
  "weight": 1,
  "is_available": true
}
```

- `variant_name`: 1–100 characters.
- `sku`: 1–50 characters, globally unique across variants.
- `price_adjustment`: number, defaults to `0`. It may be negative, but
  `base_price + price_adjustment` must stay ≥ 0; otherwise `400`.
- `weight`: positive number or `null`.
- `is_available`: boolean, defaults to `true`.
- Updates and deletes must match both `variantId` and `productId`, otherwise
  `404`.
- Duplicate variant SKU returns `409`.
- Deleting a variant referenced by cart or order items returns `409`.

### Preparation options

| Method   | Route                                        | Permission        |
| -------- | -------------------------------------------- | ----------------- |
| `POST`   | `/products/{id}/prep-options`                | `products:create` |
| `PATCH`  | `/products/{id}/prep-options/{prepOptionId}` | `products:update` |
| `DELETE` | `/products/{id}/prep-options/{prepOptionId}` | `products:update` |

Create payload:

```json
{
  "option_name": "Cleaned",
  "description": "Cleaned and gutted.",
  "preparation_fee": 2.5,
  "is_available": true
}
```

- `option_name`: 1–100 characters.
- `description`: 1–5000 characters or `null`.
- `preparation_fee`: number ≥ 0, defaults to `0`.
- `is_available`: boolean, defaults to `true`.
- Updates and deletes must match both `prepOptionId` and `productId`, otherwise
  `404`.
- Deleting a prep option referenced by cart or order items returns `409`.

Child delete responses:

```json
{
  "success": true,
  "variant_id": "...",
  "product_id": "..."
}
```

```json
{
  "success": true,
  "prep_option_id": "...",
  "product_id": "..."
}
```

## Error summary

| Status | Cause                                                                 |
| ------ | --------------------------------------------------------------------- |
| `400`  | Validation failure, empty PATCH, negative effective variant price     |
| `401`  | Missing session on a management route                                 |
| `403`  | Missing RBAC permission                                               |
| `404`  | Product, variant, or prep option not found, or hidden public product  |
| `409`  | Duplicate product/variant SKU, or deleting a referenced product/child |

## Code map

| File                                                 | Purpose                                                                           |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| `src/modules/products/products.schemas.ts`           | Zod validation for products, attributes, variants, prep options, and list queries |
| `src/modules/products/products.controller.ts`        | Staff/admin management endpoints                                                  |
| `src/modules/products/public-products.controller.ts` | Anonymous catalog endpoints                                                       |
| `src/modules/products/products.service.ts`           | Service layer and pagination envelopes                                            |
| `src/modules/products/products.repository.ts`        | Parameterized SQL, pricing rules, mapping, conflict handling                      |
| `src/modules/products/products.module.ts`            | NestJS module registration                                                        |
| `src/modules/products/spec/`                         | Unit tests for schemas, controllers, service, and repository                      |

## Not implemented yet

- Live stock quantities and out-of-stock status (owned by the inventory module)
- Cart/quote pricing and weight-step enforcement
- Product image upload/storage
- Audit logging for catalog changes
- Frontend integration
