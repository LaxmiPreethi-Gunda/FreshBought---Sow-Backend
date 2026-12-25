--Manages customer shopping carts, selected products, order placement, product quantities, final weights and order price snapshots.

--Stores customer shopping cart information.

CREATE TABLE carts (
    cart_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'active'
        CHECK (status IN ('active', 'converted', 'abandoned')),
    estimated_subtotal DECIMAL(12,2) DEFAULT 0
        CHECK (estimated_subtotal >= 0),
    currency VARCHAR(3) DEFAULT 'CAD',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

--Stores individual products added to a customer's cart.

CREATE TABLE cart_items (
    cart_item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cart_id UUID NOT NULL REFERENCES carts(cart_id)
        ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(product_id),
    variant_id UUID REFERENCES variants(variant_id),
    prep_option_id UUID REFERENCES prep_options(prep_option_id),
    requested_quantity DECIMAL(12,3) NOT NULL
        CHECK (requested_quantity > 0),
    estimated_weight DECIMAL(12,3),
    estimated_unit_price DECIMAL(10,2) NOT NULL
        CHECK (estimated_unit_price >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

--Stores the main order information after a customer places an order.

CREATE TABLE orders (
    order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR(50) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    address_id UUID REFERENCES addresses(address_id),
    slot_id UUID REFERENCES slots(slot_id),
    order_status VARCHAR(25) DEFAULT 'pending'
        CHECK (order_status IN (
            'pending',           
            'pending_review',
            'price_adjusted',           
            'ready_for_payment',
            'payment_pending',
            'confirmed',
            'processing',
            'ready',
            'out_for_delivery',
            'delivered',
            'cancelled',
            'refunded'
        )),
    estimated_subtotal DECIMAL(12,2) NOT NULL DEFAULT 0
        CHECK (estimated_subtotal >= 0),
    final_subtotal DECIMAL(12,2)
        CHECK (final_subtotal IS NULL OR final_subtotal >= 0),
    delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0
        CHECK (delivery_fee >= 0),
    tax_amount DECIMAL(10,2) NOT NULL DEFAULT 0
        CHECK (tax_amount >= 0),
    total_amount DECIMAL(12,2) NOT NULL DEFAULT 0
        CHECK (total_amount >= 0),
    currency VARCHAR(3) DEFAULT 'CAD',
    customer_consent BOOLEAN DEFAULT FALSE,
    consent_at TIMESTAMP,
    fee_snapshot JSONB DEFAULT '{}'::JSONB,
    delivery_address_snapshot JSONB DEFAULT '{}'::JSONB,
    placed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

--Stores the products belonging to each order, including the requested and final weight and price information.

CREATE TABLE order_items (
    order_item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(order_id)
        ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(product_id),
    variant_id UUID REFERENCES variants(variant_id),
    prep_option_id UUID REFERENCES prep_options(prep_option_id),
    product_name_snapshot VARCHAR(150) NOT NULL,
    sku_snapshot VARCHAR(50),
    requested_quantity DECIMAL(12,3) NOT NULL
        CHECK (requested_quantity > 0),
    estimated_weight DECIMAL(12,3),
    final_weight DECIMAL(12,3),
    estimated_unit_price DECIMAL(10,2) NOT NULL
        CHECK (estimated_unit_price >= 0),
    final_unit_price DECIMAL(10,2)
        CHECK (final_unit_price IS NULL OR final_unit_price >= 0),
    preparation_fee DECIMAL(10,2) DEFAULT 0
        CHECK (preparation_fee >= 0),
    line_total DECIMAL(12,2) NOT NULL DEFAULT 0
        CHECK (line_total >= 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

