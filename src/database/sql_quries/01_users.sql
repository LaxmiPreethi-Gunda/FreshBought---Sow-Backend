-- Active: 1791627803521@@127.0.0.1@5432@freshbought2
--Manages customer and staff accounts, their verified contact details, account status, and permissions.

--Stores registered user information.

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

--Stores verified email addresses and phone numbers.

-- CREATE TABLE user_contacts (
--     contact_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
--     user_id UUID NOT NULL REFERENCES users(id)
--         ON DELETE CASCADE,
--     contact_type VARCHAR(50) NOT NULL
--         CHECK (contact_type IN ('email', 'phone')),
--     contact_value VARCHAR(255) NOT NULL,
--     is_verified BOOLEAN DEFAULT FALSE,
--     verified_at TIMESTAMP,
--     UNIQUE (user_id, contact_type)
-- );

--Stores available roles and their permission sets.

CREATE TABLE roles (
    role_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_name VARCHAR(50) UNIQUE NOT NULL,
    permissions JSONB DEFAULT '{}'::JSONB,
    staff_mfa_required BOOLEAN DEFAULT FALSE
);

--Connects users with their assigned roles. A user can have multiple roles.

CREATE TABLE user_roles (
    user_id UUID REFERENCES users(id)
        ON DELETE CASCADE,
    role_id UUID REFERENCES roles(role_id)
        ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id)
);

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
        "deliveries": ["read"],\n        "payments": ["read"],\n        "refunds": ["create"],\n        "orders": ["read", "create", "update", "cancel"]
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
        "deliveries": ["read", "create", "update", "delete"],\n        "users": ["read", "create", "update", "delete"],\n        "roles": ["read", "create", "update", "delete"],\n        "payments": ["read"],\n        "refunds": ["create"],\n        "orders": ["read", "create", "update", "cancel"]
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


