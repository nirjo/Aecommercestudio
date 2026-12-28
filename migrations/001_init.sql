CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  preferences_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  tier_index INTEGER UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Custom Tees',
  description TEXT NOT NULL DEFAULT '',
  print_label TEXT NOT NULL DEFAULT '',
  print_format TEXT NOT NULL DEFAULT '',
  print_dimensions_cm TEXT NOT NULL DEFAULT '',
  fabric_weight TEXT NOT NULL DEFAULT '',
  fits_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  positions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  base_price_inr NUMERIC(10, 2) NOT NULL,
  hsn_code TEXT NOT NULL DEFAULT '6109',
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
  weight_grams INTEGER NOT NULL DEFAULT 220,
  image_url TEXT NOT NULL DEFAULT 'assets/collection.webp',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_variants (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#194393',
  size TEXT NOT NULL,
  fit TEXT NOT NULL DEFAULT 'Regular',
  price_inr NUMERIC(10, 2),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, color, size, fit)
);

CREATE TABLE IF NOT EXISTS product_relations (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  related_product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('related', 'frequently_bought')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (product_id, related_product_id, relation_type)
);

CREATE TABLE IF NOT EXISTS wishlists (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS coupons (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('percentage', 'flat', 'free_shipping')),
  value NUMERIC(10, 2) NOT NULL DEFAULT 0,
  min_order_value NUMERIC(10, 2) NOT NULL DEFAULT 0,
  max_discount NUMERIC(10, 2),
  expires_at TIMESTAMPTZ,
  usage_limit INTEGER,
  per_user_limit INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS addresses (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  line1 TEXT NOT NULL,
  line2 TEXT DEFAULT '',
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pincodes (
  pincode TEXT PRIMARY KEY,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zone TEXT NOT NULL DEFAULT 'rest_of_india',
  serviceable BOOLEAN NOT NULL DEFAULT TRUE,
  cod_available BOOLEAN NOT NULL DEFAULT TRUE,
  estimated_days_standard INTEGER NOT NULL DEFAULT 5,
  estimated_days_express INTEGER NOT NULL DEFAULT 2,
  surcharge_inr NUMERIC(10, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS shipping_rules (
  id SERIAL PRIMARY KEY,
  method TEXT NOT NULL CHECK (method IN ('standard', 'express', 'free')),
  label TEXT NOT NULL,
  zone TEXT NOT NULL DEFAULT '*',
  base_rate_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  per_500g_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  free_threshold_inr NUMERIC(10, 2),
  eta_days_min INTEGER NOT NULL DEFAULT 3,
  eta_days_max INTEGER NOT NULL DEFAULT 6,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL,
  shipping_address_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  delivery_mode TEXT NOT NULL DEFAULT 'Delivery',
  shipping_method TEXT NOT NULL DEFAULT 'standard',
  payment_method TEXT NOT NULL DEFAULT 'cod',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'packed', 'shipped', 'delivered', 'cancelled')),
  coupon_code TEXT,
  subtotal_inr NUMERIC(10, 2) NOT NULL,
  discount_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  shipping_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  taxable_value_inr NUMERIC(10, 2) NOT NULL,
  cgst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  sgst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  igst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_gst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_inr NUMERIC(10, 2) NOT NULL,
  needed_by TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
  variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  hsn_code TEXT NOT NULL DEFAULT '6109',
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
  color TEXT NOT NULL,
  size TEXT NOT NULL,
  fit TEXT NOT NULL,
  print_position TEXT NOT NULL DEFAULT '',
  custom_text TEXT NOT NULL DEFAULT '',
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price_inr NUMERIC(10, 2) NOT NULL,
  discount_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  taxable_value_inr NUMERIC(10, 2) NOT NULL,
  cgst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  sgst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  igst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  line_total_inr NUMERIC(10, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS coupon_usages (
  id SERIAL PRIMARY KEY,
  coupon_id INTEGER NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shipments (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  courier_provider TEXT NOT NULL DEFAULT 'mock',
  awb_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'created',
  tracking_url TEXT DEFAULT '',
  events_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoice_counters (
  id TEXT PRIMARY KEY,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('INV', 'CN')),
  financial_year TEXT NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  UNIQUE (doc_type, financial_year)
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('INV', 'CN')),
  financial_year TEXT NOT NULL,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  refund_id INTEGER,
  seller_name TEXT NOT NULL,
  seller_gstin TEXT NOT NULL,
  seller_state TEXT NOT NULL,
  seller_address TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_state TEXT NOT NULL,
  buyer_address TEXT NOT NULL,
  taxable_value_inr NUMERIC(10, 2) NOT NULL,
  cgst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  sgst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  igst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_gst_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  shipping_inr NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_inr NUMERIC(10, 2) NOT NULL,
  line_items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refunds (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  refund_type TEXT NOT NULL CHECK (refund_type IN ('full', 'partial')),
  amount_inr NUMERIC(10, 2) NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'rejected', 'processed')),
  restock_items BOOLEAN NOT NULL DEFAULT TRUE,
  restocked BOOLEAN NOT NULL DEFAULT FALSE,
  credit_note_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  admin_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT NOT NULL DEFAULT '',
  comment TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id, status);
CREATE INDEX IF NOT EXISTS idx_wishlists_user ON wishlists(user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_coupon ON coupon_usages(coupon_id, user_id);
