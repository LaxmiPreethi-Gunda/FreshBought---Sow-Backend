-- Active: 1791627803521@@127.0.0.1@5432@freshbought2
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE,
    password_hash TEXT,
    status VARCHAR(20) DEFAULT 'active'
        CHECK (status IN ('active', 'inactive', 'suspended')),
    mfa_enabled BOOLEAN DEFAULT FALSE,
    avatar_url TEXT,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    email_verified_at TIMESTAMP,
    phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
    phone_verified_at TIMESTAMP,
    last_login_at TIMESTAMP,
    deleted_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- CREATE TABLE user_contacts (
--     contact_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     user_id UUID NOT NULL REFERENCES users(id)
--         ON DELETE CASCADE,
--     contact_type VARCHAR(10) NOT NULL
--         CHECK (contact_type IN ('email', 'phone')),
--     contact_value VARCHAR(255) NOT NULL,
--     is_verified BOOLEAN DEFAULT FALSE,
--     verified_at TIMESTAMP,
--     UNIQUE (user_id, contact_type, contact_value)
-- );

CREATE TABLE roles (
    role_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_name VARCHAR(50) UNIQUE NOT NULL,
    permissions JSONB DEFAULT '{}'::JSONB,
    staff_mfa_required BOOLEAN DEFAULT FALSE
);

CREATE TABLE user_roles (
    user_id UUID REFERENCES users(id)
        ON DELETE CASCADE,
    role_id UUID REFERENCES roles(role_id)
        ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE addresses (
    address_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    address_line TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    postal_code VARCHAR(10) NOT NULL,
    address_label VARCHAR(30) DEFAULT 'Home',
    is_default BOOLEAN DEFAULT FALSE,
    recipient_name VARCHAR(100),
    recipient_phone VARCHAR(20),
    delivery_instructions TEXT,
    country VARCHAR(100) DEFAULT 'Canada',
    latitude DECIMAL(10,7),
    longitude DECIMAL(10,7),
    is_eligible BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE zones (
    zone_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zone_name VARCHAR(100) NOT NULL,
    postal_code VARCHAR(10) NOT NULL,
    delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
    delivery_capacity INT NOT NULL DEFAULT 0,
    cutoff_time TIME,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE slots (
    slot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zone_id UUID NOT NULL REFERENCES zones(zone_id),
    delivery_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    capacity INT NOT NULL,
    booked_count INT NOT NULL DEFAULT 0,
    CHECK (end_time > start_time),
    CHECK (capacity >= 0),
    CHECK (booked_count >= 0 AND booked_count <= capacity),
    UNIQUE (zone_id, delivery_date, start_time)
);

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

CREATE TABLE suppliers (
    supplier_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_name VARCHAR(150) NOT NULL,
    contact_name VARCHAR(100),
    email VARCHAR(255),
    phone VARCHAR(20),
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    postal_code VARCHAR(10),
    country VARCHAR(100),
    supplier_status VARCHAR(20) DEFAULT 'active'
        CHECK (supplier_status IN ('active', 'inactive', 'suspended')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE purchase_orders (
    purchase_order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES suppliers(supplier_id),
    purchase_order_number VARCHAR(50) UNIQUE NOT NULL,
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expected_delivery_date DATE,
    received_date TIMESTAMP,
    status VARCHAR(20) DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'submitted',
            'confirmed',
            'partially_received',
            'received',
            'cancelled'
        )),
    total_amount DECIMAL(12,2) NOT NULL DEFAULT 0
        CHECK (total_amount >= 0),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE lots (
    lot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id UUID
        REFERENCES purchase_orders(purchase_order_id),
    product_id UUID NOT NULL REFERENCES products(product_id),
    supplier_id UUID NOT NULL REFERENCES suppliers(supplier_id),
    lot_code VARCHAR(100) UNIQUE NOT NULL,
    source VARCHAR(150),
    origin_country VARCHAR(100),
    received_quantity DECIMAL(12,3) NOT NULL
        CHECK (received_quantity >= 0),
    available_quantity DECIMAL(12,3) NOT NULL DEFAULT 0
        CHECK (available_quantity >= 0),
    received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expiry_date DATE,
    qc_status VARCHAR(20) DEFAULT 'pending'
        CHECK (qc_status IN ('pending', 'passed', 'failed', 'quarantined')),
    storage_location VARCHAR(150),
    provenance JSONB DEFAULT '{}'::JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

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
    actor_user_id UUID REFERENCES users(id),
    idempotency_token VARCHAR(150) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reservations (
    reservation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_id UUID NOT NULL REFERENCES lots(lot_id),
    product_id UUID NOT NULL REFERENCES products(product_id),
    user_id UUID NOT NULL REFERENCES users(id),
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

CREATE TABLE payments (
    payment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(order_id),
    user_id UUID NOT NULL REFERENCES users(id),
    payment_provider VARCHAR(50) NOT NULL,
    provider_payment_id VARCHAR(150) UNIQUE,
    payment_method VARCHAR(50),
    authorized_amount DECIMAL(12,2) DEFAULT 0
        CHECK (authorized_amount >= 0),
    captured_amount DECIMAL(12,2) DEFAULT 0
        CHECK (captured_amount >= 0),
    refunded_amount DECIMAL(12,2) DEFAULT 0
        CHECK (refunded_amount >= 0),
    currency VARCHAR(3) DEFAULT 'CAD',
    payment_status VARCHAR(25) DEFAULT 'pending'
        CHECK (payment_status IN (
            'pending',
            'authorized',
            'captured',
            'partially_refunded',
            'refunded',
            'failed',
            'cancelled'
        )),
    idempotency_key VARCHAR(150) UNIQUE NOT NULL,
    stripe_checkout_session_id VARCHAR(255) UNIQUE,
    failure_reason TEXT,
    payment_method_details JSONB DEFAULT '{}'::JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE refunds (
    refund_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES payments(payment_id),
    order_id UUID NOT NULL REFERENCES orders(order_id),
    provider_refund_id VARCHAR(150) UNIQUE,
    refund_amount DECIMAL(12,2) NOT NULL
        CHECK (refund_amount > 0),
    refund_reason TEXT,
    refund_status VARCHAR(20) DEFAULT 'pending'
        CHECK (refund_status IN (
            'pending',
            'processing',
            'completed',
            'failed',
            'cancelled'
        )),
    idempotency_key VARCHAR(150) UNIQUE NOT NULL,
    processed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE webhook_events (
    webhook_event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_provider VARCHAR(50) NOT NULL,
    provider_event_id VARCHAR(150) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    related_payment_id UUID REFERENCES payments(payment_id),
    payload JSONB NOT NULL,
    processing_status VARCHAR(20) DEFAULT 'pending'
        CHECK (processing_status IN (
            'pending',
            'processing',
            'processed',
            'failed'
        )),
    received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP,
    error_message TEXT,
    UNIQUE (payment_provider, provider_event_id)
);

CREATE TABLE payment_reconciliation_cases (
    reconciliation_case_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL REFERENCES payments(payment_id),
    order_id UUID NOT NULL REFERENCES orders(order_id),
    webhook_event_id UUID NOT NULL UNIQUE
        REFERENCES webhook_events(webhook_event_id),
    reason_code VARCHAR(50) NOT NULL
        CHECK (reason_code IN (
            'order_not_payable',
            'reservations_unavailable',
            'amount_mismatch',
            'currency_mismatch',
            'payment_state_not_fulfillable'
        )),
    case_status VARCHAR(20) NOT NULL DEFAULT 'open'
        CHECK (case_status IN (
            'open',
            'in_review',
            'refund_pending',
            'resolved',
            'dismissed'
        )),
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP
);

CREATE INDEX idx_payment_reconciliation_cases_open
    ON payment_reconciliation_cases (created_at)
    WHERE case_status IN ('open', 'in_review', 'refund_pending');

CREATE INDEX idx_payment_reconciliation_cases_order
    ON payment_reconciliation_cases (order_id, created_at DESC);

CREATE UNIQUE INDEX idx_one_open_reconciliation_case_per_payment
    ON payment_reconciliation_cases (payment_id)
    WHERE case_status IN ('open', 'in_review', 'refund_pending');

CREATE TABLE delivery_tasks (
    delivery_task_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL UNIQUE REFERENCES orders(order_id),
    driver_user_id UUID REFERENCES users(id),
    zone_id UUID REFERENCES zones(zone_id),
    slot_id UUID REFERENCES slots(slot_id),
    route_sequence INT,
    delivery_status VARCHAR(25) DEFAULT 'pending'
        CHECK (delivery_status IN (
            'pending',
            'assigned',
            'picked_up',
            'in_transit',
            'delivered',
            'failed',
            'cancelled'
        )),
    scheduled_date DATE,
    estimated_arrival TIMESTAMP,
    actual_arrival TIMESTAMP,
    delivered_at TIMESTAMP,
    delivery_proof JSONB DEFAULT '{}'::JSONB,
    issue_code VARCHAR(50),
    issue_description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE delivery_events (
    delivery_event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    delivery_task_id UUID NOT NULL
        REFERENCES delivery_tasks(delivery_task_id)
        ON DELETE CASCADE,
    event_type VARCHAR(50) NOT NULL,
    event_description TEXT,
    event_location JSONB DEFAULT '{}'::JSONB,
    latitude DECIMAL(10,7),
    longitude DECIMAL(10,7),
    recorded_by UUID REFERENCES users(id),
    event_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    proof_image_url TEXT,
    issue_code VARCHAR(50)
);

CREATE TABLE notifications (
    notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    order_id UUID REFERENCES orders(order_id),
    notification_type VARCHAR(50) NOT NULL,
    channel VARCHAR(20) NOT NULL
        CHECK (channel IN (
            'email',
            'sms',
            'push',
            'in_app'
        )),
    template_name VARCHAR(100),
    subject VARCHAR(255),
    message TEXT NOT NULL,
    delivery_status VARCHAR(20) DEFAULT 'pending'
        CHECK (delivery_status IN (
            'pending',
            'sent',
            'delivered',
            'failed',
            'read'
        )),
    sent_at TIMESTAMP,
    read_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE support_cases (
    support_case_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_number VARCHAR(50) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    order_id UUID REFERENCES orders(order_id),
    assigned_staff_id UUID REFERENCES users(id),
    case_type VARCHAR(50) NOT NULL
        CHECK (case_type IN (
            'order_issue',
            'delivery_issue',
            'payment_issue',
            'refund_request',
            'product_issue',
            'general_question'
        )),
    priority VARCHAR(20) DEFAULT 'normal'
        CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    subject VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    case_status VARCHAR(20) DEFAULT 'open'
        CHECK (case_status IN (
            'open',
            'in_progress',
            'waiting_for_customer',
            'resolved',
            'closed'
        )),
    resolution TEXT,
    opened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE support_case_messages (
    message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    support_case_id UUID NOT NULL
        REFERENCES support_cases(support_case_id)
        ON DELETE CASCADE,
    sender_user_id UUID REFERENCES users(id),
    message TEXT NOT NULL,
    attachment_url TEXT,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audits (
    audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX idx_one_default_address
ON addresses(user_id)
WHERE is_default = TRUE;

CREATE TABLE driver_profiles (
    driver_id UUID PRIMARY KEY
        REFERENCES users(id) ON DELETE CASCADE,

    vehicle_type VARCHAR(50),
    vehicle_registration VARCHAR(50),
    license_number VARCHAR(100),

    availability_status VARCHAR(20) DEFAULT 'offline'
        CHECK (availability_status IN (
            'online', 'offline', 'busy'
        )),

    verification_status VARCHAR(20) DEFAULT 'pending'
        CHECK (verification_status IN (
            'pending', 'verified', 'rejected'
        )),

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE session (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expires_at TIMESTAMP NOT NULL,
    token TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip_address TEXT,
    user_agent TEXT,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE INDEX idx_session_user_id ON session(user_id);

CREATE TABLE account (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    account_id TEXT NOT NULL,
    provider_id TEXT NOT NULL,

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    access_token TEXT,
    refresh_token TEXT,
    id_token TEXT,

    access_token_expires_at TIMESTAMP,
    refresh_token_expires_at TIMESTAMP,

    scope TEXT,
    password TEXT,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(provider_id, account_id)
);

CREATE INDEX idx_account_user_id ON account(user_id);

CREATE TABLE verification (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    identifier TEXT NOT NULL,
    value TEXT NOT NULL,

    expires_at TIMESTAMP NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_verification_identifier
ON verification(identifier);


INSERT INTO roles (role_name, permissions)
VALUES

(
    'customer',
    '{
        "profile": ["read", "update"],
        "cart": ["read", "create", "update", "delete"],
        "orders": ["read", "create"]
    }'::jsonb
),

(
    'staff',
    '{
        "profile": ["read"],
        "products": ["read", "create", "update"],
        "orders": ["read", "update"],
        "inventory": ["read", "update"],
        "deliveries": ["read"]
    }'::jsonb
),

(
    'admin',
    '{
        "profile": ["read", "update"],
        "cart": ["read", "create", "update", "delete"],
        "orders": ["read", "create", "update", "delete"],
        "products": ["read", "create", "update", "delete"],
        "inventory": ["read", "create", "update", "delete"],
        "deliveries": ["read", "create", "update", "delete"],
        "users": ["read", "create", "update", "delete"],
        "roles": ["read", "create", "update", "delete"]
    }'::jsonb
),

(
    'driver',
    '{
        "profile": ["read"],
        "deliveries": ["read", "update"]
    }'::jsonb
)

ON CONFLICT (role_name) DO NOTHING;

CREATE TABLE employee_invitations (
    invitation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    role_id UUID NOT NULL REFERENCES roles(role_id),
    token_hash TEXT NOT NULL UNIQUE,
    invited_by UUID NOT NULL REFERENCES users(id),
    expires_at TIMESTAMP NOT NULL,
    accepted_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);