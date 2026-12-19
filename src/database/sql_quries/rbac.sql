INSERT INTO roles (role_name, permissions, staff_mfa_required)
VALUES
(
    'customer',
    '{
        "profile": ["read", "update"],
        "addresses": ["read", "create", "update", "delete"],
        "cart": ["read", "create", "update", "delete"],
        "orders": ["read", "create", "cancel"],
        "payments": ["read", "create"],
        "support": ["read", "create"]
    }'::jsonb,
    FALSE
),
(
    'staff',
    '{
        "profile": ["read", "update"],
        "products": ["read", "create", "update"],
        "orders": ["read", "update"],
        "inventory": ["read", "update"],
        "deliveries": ["read"],
        "support": ["read", "update"]
    }'::jsonb,
    TRUE
),
(
    'admin',
    '{
        "profile": ["read", "update"],
        "users": ["read", "create", "update", "delete"],
        "products": ["read", "create", "update", "delete"],
        "cart": ["read"],
        "orders": ["read", "create", "update", "delete", "cancel"],
        "addresses": ["read"],
        "payments": ["read"],
        "refunds": ["read", "create", "update"],
        "inventory": ["read", "create", "update", "delete"],
        "deliveries": ["read", "create", "update", "delete", "assign"],
        "support": ["read", "create", "update", "delete"],
        "roles": ["read", "create", "update", "delete", "assign", "remove"],
        "reports": ["read"],
        "audits": ["read"]
    }'::jsonb,
    TRUE
),
(
    'driver',
    '{
        "profile": ["read", "update"],
        "deliveries": ["read", "update"]
    }'::jsonb,
    FALSE
)
ON CONFLICT (role_name) DO NOTHING;


SELECT
    role_id,
    role_name,
    permissions,
    staff_mfa_required
FROM roles
ORDER BY role_name;

-- Assign a role to an existing user by email.
-- Replace the example email and role name before running.
-- Example:
-- INSERT INTO user_roles (user_id, role_id)
-- SELECT u.id, r.role_id
-- FROM users u
-- CROSS JOIN roles r
-- WHERE u.email = 'user@example.com'
--   AND r.role_name = 'customer'
-- ON CONFLICT (user_id, role_id) DO NOTHING;