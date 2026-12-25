INSERT INTO users (
    id,
    full_name,
    email,
    phone,
    password_hash
)
VALUES (
    '16959d93-9bb7-4b31-96a7-4275f0904882',
    'Test User Two',
    'user2@gmail.com',
    '+15145550123',
    'test-password-hash'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_contacts (
    user_id,
    contact_type,
    contact_value
)
VALUES (
    'b206c2c7-5a99-4ec0-859d-d4537ecfdc8e',
    'email',
    'user1@gmail.com'
)
ON CONFLICT (user_id, contact_type, contact_value) DO NOTHING;

INSERT INTO addresses (
    address_id,
    user_id,
    address_line,
    city,
    state,
    postal_code,
    latitude,
    longitude
)
VALUES (
    '4336fb02-ff88-47dc-9e1a-75dfd227e907',
    'b206c2c7-5a99-4ec0-859d-d4537ecfdc8e',
    '121 Toronto Street',
    'Toronto',
    'Ontario',
    'K1A 0J9',
    43.043206,
    -79.854955
)
ON CONFLICT (address_id) DO NOTHING;

INSERT INTO zones (
    zone_id,
    zone_name,
    postal_code,
    delivery_fee,
    delivery_capacity
)
VALUES (
    '7239268a-a598-4585-80f2-dd9f79ee9467',
    'Orange',
    'K1A 0J9',
    5.00,
    5
)
ON CONFLICT (zone_id) DO NOTHING;

INSERT INTO slots (
    slot_id,
    zone_id,
    delivery_date,
    start_time,
    end_time,
    capacity
)
VALUES (
    '989a7559-0ea9-4129-aaed-9fb7389250b1',
    '7239268a-a598-4585-80f2-dd9f79ee9467',
    CURRENT_DATE + 1,
    '14:30:00',
    '15:30:00',
    3
)
ON CONFLICT (slot_id) DO NOTHING;

INSERT INTO orders (
    order_number,
    user_id,
    estimated_subtotal,
    final_subtotal,
    delivery_fee,
    tax_amount,
    total_amount,
    currency,
    order_status
)
VALUES (
    'TEST-STRIPE-009',
    'b206c2c7-5a99-4ec0-859d-d4537ecfdc8e',
    20.00,
    20.00,
    5.00,
    1.25,
    26.25,
    'CAD',
    'pending'
)
ON CONFLICT (order_id) DO NOTHING;

-- Seed a backend-owned pending payment so the worker payments screen has a
-- real database row to display and the matching test customer can continue
-- through Stripe test checkout. Re-running this file leaves the attempt intact.
INSERT INTO payments (
    order_id,
    user_id,
    payment_provider,
    authorized_amount,
    captured_amount,
    refunded_amount,
    currency,
    payment_status,
    idempotency_key
)
SELECT
    o.order_id,
    o.user_id,
    'stripe',
    0,
    0,
    0,
    o.currency,
    'pending',
    'test-fixture-payment-TEST-STRIPE-009'
FROM orders o
WHERE o.order_number = 'TEST-STRIPE-009'
ON CONFLICT (idempotency_key) DO NOTHING;

SELECT
    order_id,
    user_id,
    order_status,
    total_amount,
    currency
FROM orders
WHERE order_id = '6cd12363-978a-44c0-a8d9-aeba345f4b22'
  AND user_id = '6cd12363-978a-44c0-a8d9-aeba345f4b21';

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


SELECT
    role_id,
    role_name,
    permissions,
    staff_mfa_required
FROM roles
ORDER BY role_name;

SELECT r.role_id, r.role_name
FROM user_roles ur
JOIN roles r ON ur.role_id = r.role_id
WHERE ur.user_id = '49a9ada8-7cb2-4b97-8f16-b359af034e27';

SELECT role_id, role_name
FROM roles;

INSERT INTO user_roles (user_id,role_id)
VALUES('6aa9e875-f2a7-4bdb-b1cb-615d716cc718','1685b11e-a912-4098-89e7-3c4211f110e3');

SELECT u.email, r.role_name
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN roles r ON r.role_id = ur.role_id
ORDER BY u.created_at DESC;

SELECT u.id
    FROM users u
    WHERE u.email = 'user1@gmail.com';


    INSERT INTO user_roles (user_id, role_id)
    SELECT '49a9ada8-7cb2-4b97-8f16-b359af034e27', role_id
    FROM roles
    WHERE role_name = 'admin'
    ON CONFLICT (user_id, role_id) DO NOTHING
    RETURNING user_id, role_id

     DELETE FROM user_roles
     WHERE user_id = '49a9ada8-7cb2-4b97-8f16-b359af034e27'
     AND role_id = (SELECT role_id FROM roles WHERE role_name = 'admin');
