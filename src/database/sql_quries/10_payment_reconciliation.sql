-- Durable manual-review queue for provider-confirmed payments that cannot be fulfilled.

CREATE TABLE IF NOT EXISTS payment_reconciliation_cases (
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

CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_cases_open
    ON payment_reconciliation_cases (created_at)
    WHERE case_status IN ('open', 'in_review', 'refund_pending');

CREATE INDEX IF NOT EXISTS idx_payment_reconciliation_cases_order
    ON payment_reconciliation_cases (order_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_open_reconciliation_case_per_payment
    ON payment_reconciliation_cases (payment_id)
    WHERE case_status IN ('open', 'in_review', 'refund_pending');
