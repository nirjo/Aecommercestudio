-- AIEL Design & Printing Studio — Seed Data Migration
-- Matches existing storefront catalog, Puducherry studio GST config,
-- initial stock, sample Indian pincodes, shipping rules, and promo coupons.

BEGIN;

INSERT INTO store_settings (
  id, seller_name, seller_gstin, seller_address, seller_state, seller_state_code,
  free_shipping_threshold, default_low_stock_threshold
) VALUES (
  1,
  'AIEL Design & Printing Studio',
  '34AABCA0000A1Z5',
  'Mission Street, Heritage Town, Puducherry 605001',
  'Puducherry',
  '34',
  1499,
  5
) ON CONFLICT (id) DO NOTHING;

INSERT INTO products (
  id, slug, tier_index, name, print_label, format, dimensions_cm, base_price,
  description, weight_label, weight_grams, hsn_code, gst_rate, category, tags,
  fits, palette, positions, image_url, sample_caption, tip,
  related_product_ids, fbt_product_ids, active
) VALUES
(
  'essential', 'essential', 0, 'Essential', 'A5 print', 'A5', '14.8 × 21 cm', 499,
  'Bring your ready-to-print artwork.', '160–180 GSM', 200, '6109', 5.00,
  'Essential Tees', ARRAY['a5','everyday','logo','regular'],
  ARRAY['Regular'], ARRAY['Royal blue','White','Black','Ivory','Lavender','Navy'],
  ARRAY['Left chest','Centre front','Back'],
  'assets/collection.webp', 'Royal blue T-shirt with a small wave print on the left chest',
  'Small logos and graphics',
  ARRAY['signature','elite'], ARRAY['signature'], TRUE
),
(
  'signature', 'signature', 1, 'Signature', 'A4 print', 'A4', '21 × 29.7 cm', 699,
  'Add a name, date or text to a photo.', '180–200 GSM', 240, '6109', 5.00,
  'Photo & Gift Tees', ARRAY['a4','photo','gift','custom'],
  ARRAY['Regular','Oversized'], ARRAY['Ivory','Black','White','Lavender','Royal blue','Navy'],
  ARRAY['Centre front','Back','Left chest'],
  'assets/collection.webp', 'Ivory T-shirt with a yellow flower and a purple Bloom print',
  'Photos and personal messages',
  ARRAY['elite','essential'], ARRAY['essential','elite'], TRUE
),
(
  'elite', 'elite', 2, 'Elite', 'A3 + chest logo', 'A3', '29.7 × 42 cm', 999,
  'Combine photos and text with a chest logo.', '220–240 GSM', 320, '6109', 5.00,
  'Heavyweight Oversized', ARRAY['a3','oversized','acid-wash','crew'],
  ARRAY['Oversized acid wash'], ARRAY['Charcoal','Washed navy'],
  ARRAY['Back + left chest'],
  'assets/collection.webp', 'Charcoal acid-wash T-shirt with large Pondy surf print on the back',
  'Large back design plus a chest logo',
  ARRAY['signature','essential'], ARRAY['signature'], TRUE
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO pincodes (pincode, city, state, state_code, zone, serviceable, cod_available, standard_days, express_days) VALUES
('605001', 'Puducherry', 'Puducherry', '34', 'local', TRUE, TRUE, 1, 1),
('605003', 'Muthialpet', 'Puducherry', '34', 'local', TRUE, TRUE, 1, 1),
('605008', 'Lawspet', 'Puducherry', '34', 'local', TRUE, TRUE, 2, 1),
('605014', 'Kalapet', 'Puducherry', '34', 'local', TRUE, TRUE, 2, 1),
('600001', 'Chennai', 'Tamil Nadu', '33', 'regional', TRUE, TRUE, 3, 1),
('641001', 'Coimbatore', 'Tamil Nadu', '33', 'regional', TRUE, TRUE, 3, 2),
('560001', 'Bengaluru', 'Karnataka', '29', 'metro', TRUE, TRUE, 3, 2),
('400001', 'Mumbai', 'Maharashtra', '27', 'metro', TRUE, TRUE, 4, 2),
('110001', 'New Delhi', 'Delhi', '07', 'metro', TRUE, TRUE, 5, 2),
('700001', 'Kolkata', 'West Bengal', '19', 'metro', TRUE, TRUE, 5, 3),
('795001', 'Imphal', 'Manipur', '14', 'remote', TRUE, FALSE, 7, 4),
('999999', 'Unserviceable Test', 'Puducherry', '34', 'remote', FALSE, FALSE, 7, 5)
ON CONFLICT (pincode) DO NOTHING;

INSERT INTO shipping_rules (id, method, name, zone, min_weight_g, max_weight_g, base_rate, per_500g_rate, free_above_subtotal, eta_min_days, eta_max_days, active) VALUES
('rule_std_local', 'standard', 'Standard Delivery', 'local', 0, 50000, 39, 10, 1499, 1, 2, TRUE),
('rule_std_regional', 'standard', 'Standard Delivery', 'regional', 0, 50000, 59, 15, 1499, 2, 4, TRUE),
('rule_std_all', 'standard', 'Standard Delivery', 'all', 0, 50000, 79, 20, 1499, 4, 6, TRUE),
('rule_exp_local', 'express', 'Express Delivery', 'local', 0, 50000, 79, 20, NULL, 1, 1, TRUE),
('rule_exp_all', 'express', 'Express Delivery', 'all', 0, 50000, 149, 35, NULL, 1, 3, TRUE),
('rule_free_threshold', 'free', 'Free Shipping', 'all', 0, 50000, 0, 0, 1499, 3, 6, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO coupons (id, code, type, value, min_order_value, max_discount, expires_at, usage_limit, per_user_limit, active) VALUES
('cpn_welcome10', 'WELCOME10', 'percentage', 10, 499, 250, '2027-12-31T23:59:59Z', 500, 1, TRUE),
('cpn_flat100', 'FLAT100', 'flat', 100, 699, NULL, '2027-12-31T23:59:59Z', 300, 2, TRUE),
('cpn_freeship', 'FREESHIP', 'free_shipping', 0, 499, NULL, '2027-12-31T23:59:59Z', 500, 2, TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO invoice_counters (financial_year, doc_type, last_seq) VALUES
('2026-27', 'tax_invoice', 0),
('2026-27', 'credit_note', 0)
ON CONFLICT (financial_year, doc_type) DO NOTHING;

COMMIT;
