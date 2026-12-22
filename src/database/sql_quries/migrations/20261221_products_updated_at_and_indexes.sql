-- Adds product update tracking and catalog lookup indexes.
-- Safe to run more than once against an existing database.
-- For a fresh database, use all_schemas_in_one.sql instead (it already includes these changes).

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

UPDATE products
SET updated_at = COALESCE(created_at, CURRENT_TIMESTAMP)
WHERE updated_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_products_is_available
    ON products (is_available);

CREATE INDEX IF NOT EXISTS idx_products_attributes_category
    ON products ((attributes->>'category'));

CREATE INDEX IF NOT EXISTS idx_variants_product_id
    ON variants (product_id);

CREATE INDEX IF NOT EXISTS idx_prep_options_product_id
    ON prep_options (product_id);
