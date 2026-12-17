--Manages customer delivery addresses, delivery zones, zone fees, and available delivery slots.


--Stores customer addresses and their geolocation details.


CREATE TABLE addresses (
    address_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(user_id)
        ON DELETE CASCADE,
    address_line TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    postal_code VARCHAR(10) NOT NULL,
    latitude DECIMAL(10,7),
    longitude DECIMAL(10,7),
    is_eligible BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

--Defines delivery zones, their fees, and delivery capacity.


CREATE TABLE zones (
    zone_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zone_name VARCHAR(100) NOT NULL,
    postal_code VARCHAR(10) NOT NULL,
    delivery_fee DECIMAL(10,2) NOT NULL DEFAULT 0,
    delivery_capacity INT NOT NULL DEFAULT 0,
    cutoff_time TIME,
    is_active BOOLEAN DEFAULT TRUE
);

--Stores available delivery time slots for each zone.


CREATE TABLE slots (
    slot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zone_id UUID NOT NULL REFERENCES zones(zone_id),
    delivery_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    capacity INT NOT NULL,
    booked_count INT NOT NULL DEFAULT 0,
    CHECK (end_time > start_time),
    CHECK (capacity >= 0),
    CHECK (booked_count >= 0 AND booked_count <= capacity),
    UNIQUE (zone_id, delivery_date, start_time)
);

ALTER TABLE addresses
ADD COLUMN address_label VARCHAR(30) DEFAULT 'Home',
ADD COLUMN is_default BOOLEAN DEFAULT FALSE,
ADD COLUMN recipient_name VARCHAR(100),
ADD COLUMN recipient_phone VARCHAR(20),
ADD COLUMN delivery_instructions TEXT;

CREATE UNIQUE INDEX idx_one_default_address
ON addresses(user_id)
WHERE is_default = TRUE;

ALTER TABLE addresses
ADD COLUMN country VARCHAR(100) DEFAULT 'Canada';

ALTER TABLE addresses
Add COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;