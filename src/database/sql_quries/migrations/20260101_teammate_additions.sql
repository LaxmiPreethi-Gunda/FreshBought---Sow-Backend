-- =============================================================================
-- Teammate additions migration
-- Run this once against your existing freshbought-backend database.
--
-- What it does:
--   Adds every table, column, index, view and constraint that the ported
--   freshbought-api (catalogue/cart) and freshbought-inventory-fulfilment
--   (inventory/reservations/fulfilment) modules require.
--
-- What it does NOT touch:
--   • Existing tables that are already correct are left alone.
--   • The users.id primary key is kept. All new FKs reference users(id).
--     Teammate code that queried `users.user_id` will be fixed in the
--     application layer when the modules are ported.
--   • The existing payment_reconciliation_cases table is kept as-is.
--     The inventory schema's simpler payment_reconciliations table is not
--     added because your backend already has the richer version.
--
-- Safe to re-run: every DDL statement uses IF NOT EXISTS or DROP … IF EXISTS.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. purchase_order_items
--    The inventory module links lots to individual PO lines (not PO headers).
--    Your backend lots table already has purchase_order_id → purchase_orders.
--    We add purchase_order_items and add the item-level FK to lots as an
--    optional second column; both FKs coexist.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS purchase_order_items (
    purchase_order_item_id UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id      UUID    NOT NULL REFERENCES purchase_orders(purchase_order_id) ON DELETE CASCADE,
    product_id             UUID    NOT NULL REFERENCES products(product_id),
    ordered_quantity       DECIMAL(12,3) NOT NULL CHECK (ordered_quantity > 0),
    received_quantity      DECIMAL(12,3) NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
    unit_cost              DECIMAL(10,2) NOT NULL DEFAULT 0  CHECK (unit_cost >= 0),
    created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_poi_po ON purchase_order_items (purchase_order_id);

ALTER TABLE lots
    ADD COLUMN IF NOT EXISTS purchase_order_item_id UUID
        REFERENCES purchase_order_items(purchase_order_item_id);

-- ---------------------------------------------------------------------------
-- 1. Lots: lot_status + reserved_quantity
--    lot_status gates which lots are for sale.
--    reserved_quantity tracks stock held for in-flight checkouts.
--    The DB constraint prevents over-reservation even if app code has a bug.
-- ---------------------------------------------------------------------------
ALTER TABLE lots
    ADD COLUMN IF NOT EXISTS lot_status VARCHAR(25) NOT NULL DEFAULT 'quality_hold'
        CHECK (lot_status IN (
            'quality_hold', 'available', 'allocated', 'depleted',
            'rejected',     'recalled',  'expired',   'disposed'));

ALTER TABLE lots
    ADD COLUMN IF NOT EXISTS reserved_quantity DECIMAL(12,3) NOT NULL DEFAULT 0
        CHECK (reserved_quantity >= 0);

ALTER TABLE lots DROP   CONSTRAINT IF EXISTS lots_reserved_within_available;
ALTER TABLE lots ADD    CONSTRAINT           lots_reserved_within_available
    CHECK (reserved_quantity <= available_quantity);

CREATE INDEX IF NOT EXISTS idx_lots_product_status
    ON lots (product_id, lot_status, qc_status);

-- ---------------------------------------------------------------------------
-- 2. Lot quality checks
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lot_quality_checks (
    check_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lot_id              UUID NOT NULL REFERENCES lots(lot_id) ON DELETE CASCADE,
    checked_by          UUID REFERENCES users(id),
    temperature_celsius DECIMAL(5,2),
    condition_notes     TEXT,
    result              VARCHAR(20) NOT NULL
        CHECK (result IN ('passed', 'failed', 'quarantined')),
    checked_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------------
-- 3. Categories
--    Both teammate modules define this table with slightly different column
--    names. We use ONE table with the api module's column names
--    (name, slug, subtitle, sort_order) because the catalogue service and
--    cart repository already query those exact names.
--    The inventory seed SQL uses category_name / display_order; those inserts
--    will be updated to use name / sort_order when the module is ported.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    category_id UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(100) UNIQUE NOT NULL,
    slug        VARCHAR(120) UNIQUE NOT NULL,
    subtitle    VARCHAR(200),
    description TEXT,
    image_url   TEXT,
    sort_order  INT     NOT NULL DEFAULT 0,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seed default categories (safe to re-run).
INSERT INTO categories (name, slug, sort_order) VALUES
    ('Fresh Fish', 'fresh-fish', 1),
    ('Prawns',     'prawns',     2),
    ('Crabs',      'crabs',      3),
    ('Shellfish',  'shellfish',  4)
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. Products: category FK, slug, order limits, weight_basis
-- ---------------------------------------------------------------------------
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES categories(category_id);

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS slug VARCHAR(160) UNIQUE;

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS min_order_quantity DECIMAL(10,3) NOT NULL DEFAULT 1
        CHECK (min_order_quantity > 0);

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS max_order_quantity DECIMAL(10,3)
        CHECK (max_order_quantity IS NULL OR max_order_quantity > 0);

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS weight_basis VARCHAR(20) NOT NULL DEFAULT 'whole_weight'
        CHECK (weight_basis IN ('whole_weight', 'cleaned_weight', 'fixed_pack'));

ALTER TABLE products DROP CONSTRAINT IF EXISTS products_order_limits_check;
ALTER TABLE products ADD  CONSTRAINT          products_order_limits_check
    CHECK (max_order_quantity IS NULL OR max_order_quantity >= min_order_quantity);

ALTER TABLE products DROP CONSTRAINT IF EXISTS products_base_price_nonneg;
ALTER TABLE products ADD  CONSTRAINT          products_base_price_nonneg
    CHECK (base_price >= 0);

CREATE INDEX IF NOT EXISTS idx_products_category  ON products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_available ON products (is_available);

-- ---------------------------------------------------------------------------
-- 5. prep_options: sort_order (catalogue module orders by this column)
-- ---------------------------------------------------------------------------
ALTER TABLE prep_options
    ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0;

-- ---------------------------------------------------------------------------
-- 6. Product images
--    The api module uses: url, storage_key, alt_text, is_primary, sort_order.
--    The catalogue service and cart repository already query url / sort_order,
--    so those are the canonical column names.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS product_images (
    image_id    UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  UUID    NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
    url         TEXT    NOT NULL,
    storage_key TEXT,               -- Cloudinary / object-storage key; NULL for external URLs
    alt_text    VARCHAR(200),
    is_primary  BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order  INT     NOT NULL DEFAULT 0,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX        IF NOT EXISTS idx_product_images_product ON product_images (product_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_primary_image
    ON product_images (product_id) WHERE is_primary;

-- ---------------------------------------------------------------------------
-- 7. product_stock view  (drop and recreate — safe because it holds no data)
--    Both modules read this view.
--    • catalogue / cart use: stock_kg, stock_status
--    • inventory uses:       sellable_quantity
--    Both columns are present so both modules work without code changes.
--    Logic: only lots that are available + passed QC + not expired count.
--    reserved_quantity is subtracted so the site shows what can actually
--    be added to a cart right now.
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS product_stock;

CREATE VIEW product_stock AS
SELECT
    p.product_id,

    COALESCE(
        SUM(l.available_quantity - l.reserved_quantity)
        FILTER (
            WHERE l.lot_status = 'available'
              AND l.qc_status  = 'passed'
              AND (l.expiry_date IS NULL OR l.expiry_date >= CURRENT_DATE)
        ), 0
    )::numeric(12,3) AS stock_kg,

    COALESCE(
        SUM(l.available_quantity - l.reserved_quantity)
        FILTER (
            WHERE l.lot_status = 'available'
              AND l.qc_status  = 'passed'
              AND (l.expiry_date IS NULL OR l.expiry_date >= CURRENT_DATE)
        ), 0
    )::numeric(12,3) AS sellable_quantity,

    CASE
        WHEN COALESCE(
                 SUM(l.available_quantity - l.reserved_quantity)
                 FILTER (
                     WHERE l.lot_status = 'available'
                       AND l.qc_status  = 'passed'
                       AND (l.expiry_date IS NULL OR l.expiry_date >= CURRENT_DATE)
                 ), 0
             ) <= 0  THEN 'out'
        WHEN COALESCE(
                 SUM(l.available_quantity - l.reserved_quantity)
                 FILTER (
                     WHERE l.lot_status = 'available'
                       AND l.qc_status  = 'passed'
                       AND (l.expiry_date IS NULL OR l.expiry_date >= CURRENT_DATE)
                 ), 0
             ) <= 10 THEN 'low'
        ELSE 'in'
    END AS stock_status

FROM products p
LEFT JOIN lots l ON l.product_id = p.product_id
GROUP BY p.product_id;

-- ---------------------------------------------------------------------------
-- 8. cart_items: substitution_preference
--    The api cart service inserts 'ask' as the default value and the
--    CartRepository hard-codes the string 'ask' as the fallback.
--    Keep those two values here so the CHECK matches the code exactly.
--    order_items uses a richer set (ask_me / allow_similar / no_substitute)
--    because the fulfilment module distinguishes three behaviours.
-- ---------------------------------------------------------------------------
ALTER TABLE cart_items
    ADD COLUMN IF NOT EXISTS substitution_preference VARCHAR(10) NOT NULL DEFAULT 'ask'
        CHECK (substitution_preference IN ('ask', 'none'));

-- One active cart per user — the CartRepository relies on this for ON CONFLICT.
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_cart_per_user
    ON carts (user_id) WHERE status = 'active';

-- Prevent duplicate lines (same product + variant + prep in one cart).
CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_line
    ON cart_items (
        cart_id,
        product_id,
        COALESCE(variant_id,     '00000000-0000-0000-0000-000000000000'::uuid),
        COALESCE(prep_option_id, '00000000-0000-0000-0000-000000000000'::uuid)
    );

CREATE INDEX IF NOT EXISTS idx_cart_items_cart ON cart_items (cart_id);

-- ---------------------------------------------------------------------------
-- 9. orders: widen order_status CHECK to cover all fulfilment states
--    The OrderStateService drives orders through this exact list.
--    The old values (pending, confirmed, processing, ready) are kept so any
--    existing rows remain valid during the transition.
-- ---------------------------------------------------------------------------
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_order_status_check;
ALTER TABLE orders ADD  CONSTRAINT          orders_order_status_check
    CHECK (order_status IN (
        -- fulfilment state machine
        'draft', 'payment_pending', 'placed',    'accepted',
        'picking', 'preparing',     'weighed',   'packed',
        'ready_for_dispatch',       'out_for_delivery',
        'delivered',                'delivery_failed',
        'partially_fulfilled',
        'cancelled', 'refunded',    'partially_refunded',
        -- legacy values kept for backward compatibility
        'pending', 'confirmed', 'processing', 'ready'
    ));

-- Extra columns the fulfilment module reads and writes.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancel_reason            TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancelled_at             TIMESTAMP;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS authorization_ceiling    DECIMAL(12,2)
    CHECK (authorization_ceiling    IS NULL OR authorization_ceiling    >= 0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS weight_tolerance_percent DECIMAL(5,2)
    CHECK (weight_tolerance_percent IS NULL
        OR (weight_tolerance_percent >= 0 AND weight_tolerance_percent <= 100));

-- ---------------------------------------------------------------------------
-- 10. order_items: fulfilment columns
-- ---------------------------------------------------------------------------
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS item_status VARCHAR(30) NOT NULL DEFAULT 'requested'
    CHECK (item_status IN (
        'requested', 'reserved', 'picked', 'substituted_pending_approval',
        'weighed',   'fulfilled','rejected','unavailable', 'refunded'));

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS prep_status VARCHAR(20) NOT NULL DEFAULT 'not_started'
    CHECK (prep_status IN ('not_started', 'in_progress', 'done'));

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS qc_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (qc_status IN ('pending', 'passed', 'failed'));

-- ask_me / allow_similar / no_substitute matches the fulfilment module's substitution logic.
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS substitution_preference VARCHAR(20) NOT NULL DEFAULT 'ask_me'
    CHECK (substitution_preference IN ('ask_me', 'allow_similar', 'no_substitute'));

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS substitute_product_id        UUID REFERENCES products(product_id);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS substitution_status VARCHAR(20) NOT NULL DEFAULT 'none'
    CHECK (substitution_status IN ('none', 'proposed', 'approved', 'rejected'));
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS substitution_note            TEXT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS substitution_responded_at    TIMESTAMP;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS pricing_basis_snapshot       VARCHAR(30);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS weight_basis_snapshot        VARCHAR(20);

-- ---------------------------------------------------------------------------
-- 11. Order status history
--    Every status transition is recorded here by OrderStateService.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_status_history (
    history_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id    UUID NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    from_status VARCHAR(30),
    to_status   VARCHAR(30) NOT NULL,
    changed_by  UUID REFERENCES users(id),
    note        TEXT,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_order_history_order
    ON order_status_history (order_id, created_at);

-- ---------------------------------------------------------------------------
-- 12. Order exceptions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_exceptions (
    exception_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id       UUID NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    order_item_id  UUID REFERENCES order_items(order_item_id),
    exception_type VARCHAR(30) NOT NULL
        CHECK (exception_type IN (
            'short_weight', 'out_of_stock', 'payment_failed',
            'customer_unreachable', 'late_dispatch', 'spoilage', 'recall', 'other')),
    description    TEXT,
    status         VARCHAR(20) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'resolved')),
    raised_by   UUID REFERENCES users(id),
    resolved_by UUID REFERENCES users(id),
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_order_exceptions_order ON order_exceptions (order_id);

-- ---------------------------------------------------------------------------
-- 13. Order item lots  (traceability: which physical lot went into each line)
--    Recall lookup: lot_id → order_item_id → order_id → user_id → customer.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_item_lots (
    order_item_lot_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_item_id     UUID NOT NULL REFERENCES order_items(order_item_id) ON DELETE CASCADE,
    lot_id            UUID NOT NULL REFERENCES lots(lot_id),
    reservation_id    UUID REFERENCES reservations(reservation_id),
    packed_weight     DECIMAL(12,3) NOT NULL CHECK (packed_weight > 0),
    packed_by         UUID REFERENCES users(id),
    packed_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (order_item_id, lot_id)
);

CREATE INDEX IF NOT EXISTS idx_order_item_lots_lot ON order_item_lots (lot_id);

-- ---------------------------------------------------------------------------
-- 14. delivery_tasks: add returned_to_hub status
-- ---------------------------------------------------------------------------
ALTER TABLE delivery_tasks DROP CONSTRAINT IF EXISTS delivery_tasks_delivery_status_check;
ALTER TABLE delivery_tasks ADD  CONSTRAINT          delivery_tasks_delivery_status_check
    CHECK (delivery_status IN (
        'pending', 'assigned', 'picked_up', 'in_transit',
        'delivered', 'failed', 'returned_to_hub', 'cancelled'));

-- ---------------------------------------------------------------------------
-- 15. Reservations: wire up the FK columns that could not be added at
--     CREATE TABLE time because carts and orders did not exist yet.
-- ---------------------------------------------------------------------------
ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_cart_fk;
ALTER TABLE reservations ADD  CONSTRAINT          reservations_cart_fk
    FOREIGN KEY (cart_id)  REFERENCES carts(cart_id)   ON DELETE SET NULL;

ALTER TABLE reservations DROP CONSTRAINT IF EXISTS reservations_order_fk;
ALTER TABLE reservations ADD  CONSTRAINT          reservations_order_fk
    FOREIGN KEY (order_id) REFERENCES orders(order_id);

-- ---------------------------------------------------------------------------
-- 16. Invoices
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS invoices (
    invoice_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    order_id       UUID NOT NULL REFERENCES orders(order_id),
    subtotal       DECIMAL(12,2) NOT NULL CHECK (subtotal     >= 0),
    delivery_fee   DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
    tax_amount     DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (tax_amount   >= 0),
    total_amount   DECIMAL(12,2) NOT NULL CHECK (total_amount >= 0),
    currency       VARCHAR(3)    NOT NULL DEFAULT 'CAD',
    file_url       TEXT,
    issued_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ---------------------------------------------------------------------------
-- 17. Additional indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_variants_product      ON variants           (product_id);
CREATE INDEX IF NOT EXISTS idx_prep_options_product  ON prep_options        (product_id);
CREATE INDEX IF NOT EXISTS idx_lots_product          ON lots                (product_id);
CREATE INDEX IF NOT EXISTS idx_movements_lot         ON inventory_movements (lot_id);
CREATE INDEX IF NOT EXISTS idx_movements_reference   ON inventory_movements (reference_id);
CREATE INDEX IF NOT EXISTS idx_reservations_lot_status
    ON reservations (lot_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_expiry
    ON reservations (expires_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_audits_entity ON audits (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audits_actor  ON audits (actor_user_id);

-- =============================================================================
-- END
-- =============================================================================
