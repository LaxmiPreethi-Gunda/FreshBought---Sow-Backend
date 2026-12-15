
--Manages customer payment transactions, payment status, refunds and external payment-provider notifications.


--Stores payment information for customer orders.


CREATE TABLE payments (
    payment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(order_id),
    user_id UUID NOT NULL REFERENCES users(user_id),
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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);




--Stores refund transactions related to customer payments.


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




--Stores event notifications received from external payment providers.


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


ALTER TABLE payments
ADD COLUMN stripe_checkout_session_id VARCHAR(255) UNIQUE,
ADD COLUMN failure_reason TEXT,
ADD COLUMN payment_method_details JSONB DEFAULT '{}'::JSONB;