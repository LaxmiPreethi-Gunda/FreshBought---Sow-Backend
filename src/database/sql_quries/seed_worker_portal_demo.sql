-- Demo products and sellable stock for catalogue, customer cart, and worker
-- inventory pages. Run migrations/20260101_teammate_additions.sql first.

INSERT INTO categories (name, slug, subtitle, image_url, sort_order)
VALUES (
    'Demo Seafood', 'demo-seafood', 'Sample products for local testing',
    'https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3?auto=format&fit=crop&w=1200&q=80',
    99
)
ON CONFLICT (slug) DO UPDATE
SET subtitle = EXCLUDED.subtitle, image_url = EXCLUDED.image_url;

INSERT INTO suppliers (
    supplier_id, supplier_name, contact_name, email, phone, city, state,
    postal_code, country, supplier_status
)
VALUES (
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1930',
    'FreshBought Demo Fisheries', 'Demo Receiving Desk', 'demo-supplier@freshbought.local',
    '+1-416-555-0199', 'Toronto', 'Ontario', 'M5V 2T6', 'Canada', 'active'
)
ON CONFLICT (supplier_id) DO UPDATE
SET supplier_name = EXCLUDED.supplier_name, supplier_status = 'active';

INSERT INTO products (
    product_id, product_name, description, sku, species, unit, weight_step,
    pricing_basis, base_price, attributes, is_available, category_id, slug,
    min_order_quantity, max_order_quantity, weight_basis
)
VALUES
(
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1931', 'Atlantic Salmon Fillet',
    'Fresh demo salmon fillet, priced by kilogram.', 'DEMO-SALMON-001',
    'Salmon', 'kg', 0.25, 'per_kg', 24.99,
    '{"origin":"Canada","featured":true,"minKg":0.25,"maxKg":8}'::jsonb,
    TRUE, (SELECT category_id FROM categories WHERE slug = 'demo-seafood'),
    'demo-atlantic-salmon-fillet', 0.25, 8, 'cleaned_weight'
),
(
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1932', 'Jumbo White Shrimp',
    'Peeled demo shrimp, priced by kilogram.', 'DEMO-SHRIMP-001',
    'Shrimp', 'kg', 0.25, 'per_kg', 19.50,
    '{"origin":"Canada","featured":true,"minKg":0.25,"maxKg":8}'::jsonb,
    TRUE, (SELECT category_id FROM categories WHERE slug = 'demo-seafood'),
    'demo-jumbo-white-shrimp', 0.25, 8, 'cleaned_weight'
),
(
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1933', 'Atlantic Cod Loin',
    'Fresh demo cod loin, priced by kilogram.', 'DEMO-COD-001',
    'Cod', 'kg', 0.25, 'per_kg', 22.00,
    '{"origin":"Canada","featured":true,"minKg":0.25,"maxKg":8}'::jsonb,
    TRUE, (SELECT category_id FROM categories WHERE slug = 'demo-seafood'),
    'demo-atlantic-cod-loin', 0.25, 8, 'cleaned_weight'
)
ON CONFLICT (product_id) DO UPDATE SET
    product_name = EXCLUDED.product_name,
    description = EXCLUDED.description,
    base_price = EXCLUDED.base_price,
    attributes = EXCLUDED.attributes,
    is_available = TRUE,
    category_id = EXCLUDED.category_id;

INSERT INTO product_images (image_id, product_id, url, alt_text, is_primary, sort_order)
VALUES
(
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1941',
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1931',
    'https://images.unsplash.com/photo-1510130387422-82bed34b37e9?auto=format&fit=crop&w=1200&q=80',
    'Fresh salmon fillet on ice', TRUE, 0
),
(
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1942',
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1932',
    'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=1200&q=80',
    'Fresh shrimp ready to cook', TRUE, 0
),
(
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1943',
    'aa5e8f22-97c7-4e0c-8d46-c513ad4e1933',
    'https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3?auto=format&fit=crop&w=1200&q=80',
    'Fresh cod fillet on ice', TRUE, 0
)
ON CONFLICT (image_id) DO UPDATE SET
    url = EXCLUDED.url,
    alt_text = EXCLUDED.alt_text,
    is_primary = TRUE,
    sort_order = EXCLUDED.sort_order;

INSERT INTO lots (
    product_id, supplier_id, lot_code, source, origin_country,
    received_quantity, available_quantity, expiry_date, qc_status,
    storage_location, lot_status, reserved_quantity
)
SELECT p.product_id, s.supplier_id, seed.lot_code, 'Demo test stock', 'Canada',
       30, 30, CURRENT_DATE + 30, 'passed', 'Demo cold room', 'available', 0
FROM (VALUES
    ('DEMO-SALMON-LOT-001', 'DEMO-SALMON-001'),
    ('DEMO-SHRIMP-LOT-001', 'DEMO-SHRIMP-001'),
    ('DEMO-COD-LOT-001', 'DEMO-COD-001')
) AS seed(lot_code, sku)
JOIN products p ON p.sku = seed.sku
JOIN suppliers s ON s.supplier_id = 'aa5e8f22-97c7-4e0c-8d46-c513ad4e1930'
ON CONFLICT (lot_code) DO NOTHING;
