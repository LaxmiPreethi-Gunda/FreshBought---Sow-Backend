


--Manages available seafood stock, stock increases and decreases, and temporary stock reservations for customer orders.



--Records every stock movement, including stock received, sold, adjusted, damaged or returned.


CREATE TABLE inventory_movements (
    movement_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_id UUID NOT NULL REFERENCES lots(lot_id),
    product_id UUID NOT NULL REFERENCES products(product_id),
    movement_type VARCHAR(30) NOT NULL
        CHECK (movement_type IN (
            'purchase_received',
            'sale',
            'reservation',
            'reservation_release',
            'adjustment',
            'damage',
            'return'
        )),
    quantity_delta DECIMAL(12,3) NOT NULL
        CHECK (quantity_delta <> 0),
    cause TEXT,
    reference_id UUID,
    actor_user_id UUID REFERENCES users(user_id),
    idempotency_token VARCHAR(150) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);



--Stores stock temporarily reserved for a customer or order.


CREATE TABLE reservations (
    reservation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_id UUID NOT NULL REFERENCES lots(lot_id),
    product_id UUID NOT NULL REFERENCES products(product_id),
    user_id UUID NOT NULL REFERENCES users(user_id),
    cart_id UUID,
    order_id UUID,
    reserved_quantity DECIMAL(12,3) NOT NULL
        CHECK (reserved_quantity > 0),
    status VARCHAR(20) DEFAULT 'active'
        CHECK (status IN (
            'active',
            'confirmed',
            'released',
            'expired',
            'cancelled'
        )),
    reserved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    idempotency_token VARCHAR(150) UNIQUE NOT NULL,
    CHECK (expires_at IS NULL OR expires_at > reserved_at)
);