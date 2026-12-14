--Manages seafood suppliers, purchase orders, received stock batches, quality checks and product traceability.


--Stores supplier information and contact details.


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



--Stores orders placed by FreshBought with suppliers to purchase seafood products.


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



--Stores each received seafood batch, including its origin, dates, quality-control status and storage location.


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