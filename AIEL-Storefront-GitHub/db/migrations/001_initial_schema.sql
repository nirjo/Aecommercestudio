-- AIEL Design & Printing Studio — Initial Relational Schema (PostgreSQL 15+)
-- Covers: Users, Products, Variant Stock, Wishlists, Coupons & Usage, Addresses,
-- Pincodes, Shipping Rules, Orders & Items, Shipments, Refunds, Reviews,
-- Transactional GST Invoices & Financial-Year Invoice Counters.

BEGIN;

CREATE TABLE IF NOT EXISTS store_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  seller_name TEXT NOT NULL DEFAULT 'AIEL Design & Printing Studio',
  seller_gstin VARCHAR(15) NOT NULL DEFAULT '34AABCA0000A1Z5',
  seller_address TEXT NOT NULL DEFAULT 'Mission Street, Heritage Town, Puducherry 605001',
  seller_state TEXT NOT NULL DEFAULT 'Puducherry',
  seller_state_code VARCHAR(2) NOT NULL DEFAULT '34',
  free_shipping_threshold INTEGER NOT NULL DEFAULT 1499 CHECK (free_shipping_threshold >= 0),
  default_low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (default_low_stock_threshold >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  phone VARCHAR(20) NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  gstin VARCHAR(15) NOT NULL DEFAULT '',
  preferences JSONB NOT NULL DEFAULT '{"defaultFit":"Regular","defaultSize":"M","whatsappUpdates":true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  tier_index INTEGER,
  name TEXT NOT NULL,
  print_label TEXT NOT NULL,
  format TEXT NOT NULL,
  dimensions_cm TEXT NOT NULL,
  base_price INTEGER NOT NULL CHECK (base_price >= 0),
  description TEXT NOT NULL,
  weight_label TEXT NOT NULL,
  weight_grams INTEGER NOT NULL DEFAULT 220 CHECK (weight_grams > 0),
  hsn_code VARCHAR(8) NOT NULL DEFAULT '6109',
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 5.00 CHECK (gst_rate >= 0),
  category TEXT NOT NULL DEFAULT 'Custom Tees',
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  fits TEXT[] NOT NULL DEFAULT ARRAY['Regular']::TEXT[],
  palette TEXT[] NOT NULL DEFAULT ARRAY['Black','White']::TEXT[],
  positions TEXT[] NOT NULL DEFAULT ARRAY['Centre front','Back','Left chest']::TEXT[],
  image_url TEXT NOT NULL DEFAULT '',
  sample_caption TEXT NOT NULL DEFAULT '',
  tip TEXT NOT NULL DEFAULT '',
  related_product_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  fbt_product_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  fit TEXT NOT NULL,
  color TEXT NOT NULL,
  size TEXT NOT NULL CHECK (size IN ('S','M','L','XL','XXL','XXXL')),
  sku TEXT NOT NULL UNIQUE,
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  price_override INTEGER CHECK (price_override IS NULL OR price_override >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, fit, color, size)
);

CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_variants_low_stock ON product_variants(stock_qty, low_stock_threshold);

CREATE TABLE IF NOT EXISTS wishlists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_fit TEXT NOT NULL DEFAULT '',
  variant_color TEXT NOT NULL DEFAULT '',
  variant_size TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id, variant_fit, variant_color, variant_size)
);

CREATE INDEX IF NOT EXISTS idx_wishlists_user ON wishlists(user_id);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('percentage', 'flat', 'free_shipping')),
  value NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (value >= 0),
  min_order_value INTEGER NOT NULL DEFAULT 0 CHECK (min_order_value >= 0),
  max_discount INTEGER CHECK (max_discount IS NULL OR max_discount >= 0),
  expires_at TIMESTAMPTZ,
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  per_user_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  recipient_name TEXT NOT NULL,
  phone VARCHAR(20) NOT NULL,
  line1 TEXT NOT NULL,
  line2 TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  state_code VARCHAR(2) NOT NULL,
  pincode CHAR(6) NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(user_id);

CREATE TABLE IF NOT EXISTS pincodes (
  pincode CHAR(6) PRIMARY KEY CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  state_code VARCHAR(2) NOT NULL,
  zone TEXT NOT NULL CHECK (zone IN ('local', 'regional', 'metro', 'national', 'remote')),
  serviceable BOOLEAN NOT NULL DEFAULT TRUE,
  cod_available BOOLEAN NOT NULL DEFAULT TRUE,
  standard_days INTEGER NOT NULL DEFAULT 4 CHECK (standard_days > 0),
  express_days INTEGER NOT NULL DEFAULT 2 CHECK (express_days > 0),
  standard_rate_override INTEGER CHECK (standard_rate_override IS NULL OR standard_rate_override >= 0),
  express_rate_override INTEGER CHECK (express_rate_override IS NULL OR express_rate_override >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shipping_rules (
  id TEXT PRIMARY KEY,
  method TEXT NOT NULL CHECK (method IN ('standard', 'express', 'free')),
  name TEXT NOT NULL,
  zone TEXT NOT NULL DEFAULT 'all',
  min_weight_g INTEGER NOT NULL DEFAULT 0 CHECK (min_weight_g >= 0),
  max_weight_g INTEGER NOT NULL DEFAULT 100000 CHECK (max_weight_g >= min_weight_g),
  base_rate INTEGER NOT NULL DEFAULT 0 CHECK (base_rate >= 0),
  per_500g_rate INTEGER NOT NULL DEFAULT 0 CHECK (per_500g_rate >= 0),
  free_above_subtotal INTEGER CHECK (free_above_subtotal IS NULL OR free_above_subtotal >= 0),
  eta_min_days INTEGER NOT NULL DEFAULT 2 CHECK (eta_min_days > 0),
  eta_max_days INTEGER NOT NULL DEFAULT 5 CHECK (eta_max_days >= eta_min_days),
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  guest_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'packed', 'shipped', 'delivered', 'cancelled')),
  payment_method TEXT NOT NULL DEFAULT 'cod' CHECK (payment_method IN ('cod', 'whatsapp_confirm', 'prepaid')),
  fulfillment_mode TEXT NOT NULL DEFAULT 'delivery' CHECK (fulfillment_mode IN ('pickup', 'delivery')),
  shipping_method TEXT NOT NULL DEFAULT 'standard',
  shipping_address JSONB NOT NULL,
  buyer_gstin VARCHAR(15) NOT NULL DEFAULT '',
  requested_date DATE,
  coupon_code TEXT NOT NULL DEFAULT '',
  subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  shipping_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (shipping_amount >= 0),
  taxable_amount NUMERIC(12,2) NOT NULL CHECK (taxable_amount >= 0),
  cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  igst_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (igst_amount >= 0),
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  stock_deducted BOOLEAN NOT NULL DEFAULT TRUE,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  variant_id TEXT REFERENCES product_variants(id),
  product_name TEXT NOT NULL,
  fit TEXT NOT NULL,
  color TEXT NOT NULL,
  size TEXT NOT NULL,
  position TEXT NOT NULL,
  custom_text TEXT NOT NULL DEFAULT '',
  art_name TEXT NOT NULL DEFAULT '',
  logo_name TEXT NOT NULL DEFAULT '',
  hsn_code VARCHAR(8) NOT NULL,
  gst_rate NUMERIC(5,2) NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  taxable_value NUMERIC(12,2) NOT NULL CHECK (taxable_value >= 0),
  cgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  sgst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  igst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS coupon_usages (
  id TEXT PRIMARY KEY,
  coupon_id TEXT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  user_identifier TEXT NOT NULL,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  discount_amount NUMERIC(12,2) NOT NULL CHECK (discount_amount >= 0),
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (coupon_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_coupon_usages_lookup ON coupon_usages(coupon_id, user_identifier);

CREATE TABLE IF NOT EXISTS shipments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  courier_provider TEXT NOT NULL,
  awb_number TEXT NOT NULL UNIQUE,
  tracking_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'manifested', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'rto', 'cancelled')),
  events_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_counters (
  financial_year VARCHAR(7) NOT NULL,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('tax_invoice', 'credit_note')),
  last_seq INTEGER NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (financial_year, doc_type)
);

-- Transactional helper function for gap-free sequential GST numbering:
-- e.g. INV/2026-27/000001 or CN/2026-27/000001
CREATE OR REPLACE FUNCTION next_gst_document_number(p_fy VARCHAR(7), p_doc_type TEXT)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_seq INTEGER;
  v_prefix TEXT;
BEGIN
  v_prefix := CASE WHEN p_doc_type = 'credit_note' THEN 'CN' ELSE 'INV' END;
  INSERT INTO invoice_counters (financial_year, doc_type, last_seq)
  VALUES (p_fy, p_doc_type, 1)
  ON CONFLICT (financial_year, doc_type)
  DO UPDATE SET last_seq = invoice_counters.last_seq + 1, updated_at = NOW()
  RETURNING last_seq INTO v_seq;

  RETURN v_prefix || '/' || p_fy || '/' || LPAD(v_seq::TEXT, 6, '0');
END;
$$;

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL UNIQUE,
  financial_year VARCHAR(7) NOT NULL,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('tax_invoice', 'credit_note')),
  parent_invoice_id TEXT REFERENCES invoices(id),
  seller_snapshot JSONB NOT NULL,
  buyer_snapshot JSONB NOT NULL,
  items_snapshot JSONB NOT NULL,
  taxable_total NUMERIC(12,2) NOT NULL,
  cgst_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  sgst_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  igst_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(12,2) NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoices_order ON invoices(order_id);

CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('full', 'partial')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected', 'processed')),
  restock_items BOOLEAN NOT NULL DEFAULT FALSE,
  restocked_done BOOLEAN NOT NULL DEFAULT FALSE,
  credit_note_id TEXT REFERENCES invoices(id),
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_refunds_order ON refunds(order_id);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, user_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_product_status ON reviews(product_id, status);

COMMIT;
