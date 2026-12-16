--Manages customer and staff accounts, their verified contact details, account status, and permissions.


--Stores registered user information.

CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE,
    password_hash TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'active'
        CHECK (status IN ('active', 'inactive', 'suspended')),
    mfa_enabled BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

--Stores verified email addresses and phone numbers.

CREATE TABLE user_contacts (
    contact_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(user_id)
        ON DELETE CASCADE,
    contact_type VARCHAR(10) NOT NULL
        CHECK (contact_type IN ('email', 'phone')),
    contact_value VARCHAR(255) NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    verified_at TIMESTAMP,
    UNIQUE (user_id, contact_type, contact_value)
);


--Stores available roles and their permission sets.


CREATE TABLE roles (
    role_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_name VARCHAR(50) UNIQUE NOT NULL,
    permissions JSONB DEFAULT '{}'::JSONB,
    staff_mfa_required BOOLEAN DEFAULT FALSE
);

--Connects users with their assigned roles. A user can have multiple roles.

CREATE TABLE user_roles (
    user_id UUID REFERENCES users(user_id)
        ON DELETE CASCADE,
    role_id UUID REFERENCES roles(role_id)
        ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id)
);


ALTER TABLE users
ADD COLUMN avatar_url TEXT,
ADD COLUMN email_verified_at TIMESTAMP,
ADD COLUMN phone_verified_at TIMESTAMP,
ADD COLUMN last_login_at TIMESTAMP,
ADD COLUMN deleted_at TIMESTAMP;


CREATE TABLE driver_profiles (
    driver_id UUID PRIMARY KEY
        REFERENCES users(user_id) ON DELETE CASCADE,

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
