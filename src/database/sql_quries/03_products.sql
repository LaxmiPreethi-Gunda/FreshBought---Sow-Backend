--Manages products, their different variants, pricing information, preparation options, and availability.

--Stores the main product information.

CREATE TABLE products (
    product_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_name VARCHAR(150) NOT NULL,
    description TEXT,
    sku VARCHAR(50) UNIQUE NOT NULL,
    species VARCHAR(100),
    unit VARCHAR(30) NOT NULL,
    weight_step DECIMAL(10,3),
    pricing_basis VARCHAR(30) NOT NULL
        CHECK (pricing_basis IN ('per_kg', 'per_unit', 'fixed')),
    base_price DECIMAL(10,2) NOT NULL,
    attributes JSONB DEFAULT '{}'::JSONB,
    is_available BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

--Stores different variations of a product.

CREATE TABLE variants (
    variant_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(product_id)
        ON DELETE CASCADE,
    variant_name VARCHAR(100) NOT NULL,
    sku VARCHAR(50) UNIQUE NOT NULL,
    price_adjustment DECIMAL(10,2) DEFAULT 0,
    weight DECIMAL(10,3),
    is_available BOOLEAN DEFAULT TRUE
);

--Stores preparation choices available for products, along with their additional charges.

CREATE TABLE prep_options (
    prep_option_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(product_id)
        ON DELETE CASCADE,
    option_name VARCHAR(100) NOT NULL,
    description TEXT,
    preparation_fee DECIMAL(10,2) DEFAULT 0,
    is_available BOOLEAN DEFAULT TRUE
);

CREATE INDEX idx_products_is_available ON products (is_available);
CREATE INDEX idx_products_attributes_category ON products ((attributes->>'category'));
CREATE INDEX idx_variants_product_id ON variants (product_id);
CREATE INDEX idx_prep_options_product_id ON prep_options (product_id);
