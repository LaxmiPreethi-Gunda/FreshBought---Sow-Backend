
INSERT INTO users (full_name, email, password_hash) VALUES (
    'test usertwo',
    'user2@gmail.com',
    'password'
);

-- 16959d93-9bb7-4b31-96a7-4275f0904882

INSERT INTO user_contacts(user_id,contact_type,contact_value)
VALUES (
    '16959d93-9bb7-4b31-96a7-4275f0904882',
    'email',
    'user2@gmail.com'
)
RETURNING contact_id;

-- 61f5b9d3-0483-4226-896f-8b66e6c99acb

INSERT INTO orders (
    order_number,
    user_id,
    address_id,
    slot_id,
    estimated_subtotal,
    final_subtotal,
    delivery_fee,
    tax_amount,
    total_amount,
    currency,
    order_status
)
VALUES (
    'TEST-STRIPE-003',
    '16959d93-9bb7-4b31-96a7-4275f0904882',
    '4336fb02-ff88-47dc-9e1a-75dfd227e907',
    '989a7559-0ea9-4129-aaed-9fb7389250b1',
    20.00,
    20.00,
    5.00,
    1.25,
    26.25,
    'CAD',
    'pending'
)
RETURNING order_id;
-- 	fe46df4f-d7c7-4ff6-b3b2-f81b37dec9a1

INSERT INTO addresses(
    user_id,
    address_line,
    city,
    state,
    postal_code,
    latitude,
    longitude
    ) VALUES (
        '16959d93-9bb7-4b31-96a7-4275f0904882',
        '121 tronto',
        'Canada',
        'Tronto',
        'K1A 0J9',
        43.043206,
        20.854955
    ) RETURNING address_id;

-- 4336fb02-ff88-47dc-9e1a-75dfd227e907

INSERT INTO zones (zone_name,postal_code,delivery_fee,delivery_capacity) VALUES (
    'Orange',
    'K1A 0J9',
    '100',
    5
) RETURNING zone_id;
--7239268a-a598-4585-80f2-dd9f79ee9467

INSERT INTO slots (
    zone_id,
    delivery_date,
    start_time,
    end_time,
    capacity
)
VALUES (
    '7239268a-a598-4585-80f2-dd9f79ee9467',
    '2026-12-15',
    '14:30:00',
    '15:30:00',
    3
)
RETURNING slot_id;

--989a7559-0ea9-4129-aaed-9fb7389250b1

SELECT
        order_id,
        user_id,
        order_status,
        total_amount,
        currency
      FROM orders
      WHERE order_id ='6cd12363-978a-44c0-a8d9-aeba345f4b21'
        AND user_id = '16959d93-9bb7-4b31-96a7-4275f0904882';

SELECT
    payment_status,
    provider_payment_id,
    captured_amount
FROM payments
WHERE order_id = '6cd12363-978a-44c0-a8d9-aeba345f4b21';

SELECT order_status
FROM orders
WHERE order_id = '6cd12363-978a-44c0-a8d9-aeba345f4b21';

SELECT
    event_type,
    processing_status,
    processed_at
FROM webhook_events
ORDER BY received_at DESC;