
-- Stores notifications sent to customers and staff.


CREATE TABLE notifications (
    notification_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(user_id)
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

--Stores customer complaints, questions, refund requests and support conversations.

CREATE TABLE support_cases (
    support_case_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_number VARCHAR(50) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(user_id),
    order_id UUID REFERENCES orders(order_id),
    assigned_staff_id UUID REFERENCES users(user_id),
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

--Stores individual messages exchanged between customers and support staff.

CREATE TABLE support_case_messages (
    message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    support_case_id UUID NOT NULL
        REFERENCES support_cases(support_case_id)
        ON DELETE CASCADE,
    sender_user_id UUID REFERENCES users(user_id),
    message TEXT NOT NULL,
    attachment_url TEXT,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

--Stores records of important actions performed by users and staff members.

CREATE TABLE audits (
    audit_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES users(user_id),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);