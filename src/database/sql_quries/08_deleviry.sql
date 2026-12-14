
--Manages delivery assignments, driver information, delivery routes, delivery progress and proof of delivery.



--Stores delivery assignments for customer orders.


CREATE TABLE delivery_tasks (
    delivery_task_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL UNIQUE REFERENCES orders(order_id),
    driver_user_id UUID REFERENCES users(user_id),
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




--Stores the history of delivery status changes and driver activities.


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
    recorded_by UUID REFERENCES users(user_id),
    event_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    proof_image_url TEXT,
    issue_code VARCHAR(50)
);