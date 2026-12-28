'use strict';
const crypto = require('crypto');
const db = require('./db');
const { runMigrations } = require('./migrate');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

const COLOR_HEX = {
  'Royal blue': '#194393',
  'White': '#ffffff',
  'Black': '#28282f',
  'Ivory': '#faf1df',
  'Lavender': '#cbbbeb',
  'Navy': '#222e51',
  'Charcoal': '#48474d',
  'Washed navy': '#3a4559'
};

const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

const SEED_PRODUCTS = [
  {
    tier_index: 0,
    slug: 'essential-a5-tee',
    name: 'Essential',
    category: 'Custom Tees',
    description: 'Bring your ready-to-print artwork.',
    print_label: 'A5 print',
    print_format: 'A5',
    print_dimensions_cm: '14.8 × 21 cm',
    fabric_weight: '160–180 GSM',
    fits: ['Regular'],
    positions: ['Left chest', 'Centre front', 'Back'],
    colors: ['Royal blue', 'White', 'Black', 'Ivory', 'Lavender', 'Navy'],
    base_price_inr: 499,
    hsn_code: '6109',
    gst_rate: 5,
    weight_grams: 180,
    image_url: 'assets/collection.webp'
  },
  {
    tier_index: 1,
    slug: 'signature-a4-tee',
    name: 'Signature',
    category: 'Custom Tees',
    description: 'Add a name, date or text to a photo.',
    print_label: 'A4 print',
    print_format: 'A4',
    print_dimensions_cm: '21 × 29.7 cm',
    fabric_weight: '180–200 GSM',
    fits: ['Regular', 'Oversized'],
    positions: ['Centre front', 'Back', 'Left chest'],
    colors: ['Ivory', 'Black', 'White', 'Lavender', 'Royal blue', 'Navy'],
    base_price_inr: 699,
    hsn_code: '6109',
    gst_rate: 5,
    weight_grams: 220,
    image_url: 'assets/photo-tee.webp'
  },
  {
    tier_index: 2,
    slug: 'elite-a3-crew-tee',
    name: 'Elite',
    category: 'Oversized Acid Wash',
    description: 'Combine photos and text with a chest logo.',
    print_label: 'A3 + chest logo',
    print_format: 'A3',
    print_dimensions_cm: '29.7 × 42 cm',
    fabric_weight: '220–240 GSM',
    fits: ['Oversized acid wash'],
    positions: ['Back + left chest'],
    colors: ['Charcoal', 'Washed navy'],
    base_price_inr: 999,
    hsn_code: '6109',
    gst_rate: 5,
    weight_grams: 280,
    image_url: 'assets/crew-tees.webp'
  }
];

async function seedDatabase(options = {}) {
  await runMigrations();

  const defaultSettings = [
    ['seller', {
      name: process.env.SELLER_NAME || 'AIEL Design & Printing Studio',
      gstin: process.env.SELLER_GSTIN || '34AABCA1234D1Z5',
      state: process.env.SELLER_STATE || 'Puducherry',
      address: process.env.SELLER_ADDRESS || 'Mission Street, White Town, Puducherry 605001, India',
      phone: '+91 91502 34277'
    }],
    ['feature_flags', {
      wishlist: true,
      coupons: true,
      upsells: true,
      accounts: true,
      pincodeCheck: true,
      checkout: true,
      reviews: true,
      gstInvoices: true,
      dataExport: true,
      admin: true
    }]
  ];

  for (const [k, v] of defaultSettings) {
    await db.query(
      `INSERT INTO app_settings (key, value_json) VALUES ($1, $2::jsonb) ON CONFLICT (key) DO NOTHING`,
      [k, JSON.stringify(v)]
    );
  }

  const adminEmail = (options.adminEmail || process.env.ADMIN_EMAIL || 'admin@aielstudio.in').toLowerCase();
  const adminPass = options.adminPassword || process.env.ADMIN_PASSWORD || crypto.randomBytes(16).toString('hex');
  const existingAdmin = await db.query(`SELECT id FROM users WHERE email = $1`, [adminEmail]);
  if (!existingAdmin.rows.length) {
    await db.query(
      `INSERT INTO users (email, password_hash, name, phone, role, preferences_json)
       VALUES ($1, $2, $3, $4, 'admin', '{}'::jsonb)
       ON CONFLICT (email) DO NOTHING`,
      [adminEmail, hashPassword(adminPass), 'AIEL Studio Admin', '+919150234277']
    );
    if (!options.adminPassword && !process.env.ADMIN_PASSWORD && process.env.NODE_ENV !== 'test') {
      console.log(`Initial admin account created for ${adminEmail}. Set ADMIN_PASSWORD in env or update via DB/CLI.`);
    }
  }

  const productIdsBySlug = {};
  for (const p of SEED_PRODUCTS) {
    const res = await db.query(
      `INSERT INTO products
       (tier_index, slug, name, category, description, print_label, print_format, print_dimensions_cm, fabric_weight, fits_json, positions_json, base_price_inr, hsn_code, gst_rate, weight_grams, image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13,$14,$15,$16)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [
        p.tier_index, p.slug, p.name, p.category, p.description, p.print_label, p.print_format,
        p.print_dimensions_cm, p.fabric_weight, JSON.stringify(p.fits), JSON.stringify(p.positions),
        p.base_price_inr, p.hsn_code, p.gst_rate, p.weight_grams, p.image_url
      ]
    );
    const productId = res.rows[0].id;
    productIdsBySlug[p.slug] = productId;

    for (const fit of p.fits) {
      for (const color of p.colors) {
        for (const size of SIZES) {
          const sku = `${p.name.slice(0, 3).toUpperCase()}-${color.replace(/\s+/g, '').slice(0, 4).toUpperCase()}-${fit.slice(0, 3).toUpperCase()}-${size}`;
          await db.query(
            `INSERT INTO product_variants (product_id, sku, color, color_hex, size, fit, price_inr, stock, low_stock_threshold)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
             ON CONFLICT (product_id, color, size, fit) DO NOTHING`,
            [productId, sku, color, COLOR_HEX[color] || '#194393', size, fit, p.base_price_inr, 25, 5]
          );
        }
      }
    }
  }

  const relations = [
    [productIdsBySlug['essential-a5-tee'], productIdsBySlug['signature-a4-tee'], 'related', 1],
    [productIdsBySlug['essential-a5-tee'], productIdsBySlug['elite-a3-crew-tee'], 'frequently_bought', 1],
    [productIdsBySlug['signature-a4-tee'], productIdsBySlug['elite-a3-crew-tee'], 'related', 1],
    [productIdsBySlug['signature-a4-tee'], productIdsBySlug['essential-a5-tee'], 'frequently_bought', 1],
    [productIdsBySlug['elite-a3-crew-tee'], productIdsBySlug['signature-a4-tee'], 'related', 1],
    [productIdsBySlug['elite-a3-crew-tee'], productIdsBySlug['essential-a5-tee'], 'frequently_bought', 1]
  ];
  for (const [pid, rid, type, order] of relations) {
    if (pid && rid) {
      await db.query(
        `INSERT INTO product_relations (product_id, related_product_id, relation_type, sort_order)
         VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
        [pid, rid, type, order]
      );
    }
  }

  const shippingRules = [
    ['standard', 'Standard Delivery', '*', 49, 20, 1499, 4, 6],
    ['express', 'Express Air Delivery', '*', 129, 35, null, 1, 2],
    ['free', 'Free Shipping', '*', 0, 0, 1499, 4, 6],
    ['standard', 'Local Puducherry Standard', 'local', 29, 10, 999, 1, 2],
    ['express', 'Local Puducherry Same/Next Day', 'local', 79, 15, null, 1, 1]
  ];
  const ruleCount = await db.query('SELECT COUNT(*)::int AS c FROM shipping_rules');
  if (ruleCount.rows[0].c === 0) {
    for (const r of shippingRules) {
      await db.query(
        `INSERT INTO shipping_rules (method, label, zone, base_rate_inr, per_500g_inr, free_threshold_inr, eta_days_min, eta_days_max)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        r
      );
    }
  }

  const pincodes = [
    ['605001', 'Puducherry', 'Puducherry', 'local', true, true, 1, 1, 0],
    ['605003', 'Puducherry', 'Puducherry', 'local', true, true, 1, 1, 0],
    ['605008', 'Puducherry', 'Puducherry', 'local', true, true, 2, 1, 0],
    ['605014', 'Puducherry', 'Puducherry', 'local', true, true, 2, 1, 0],
    ['600001', 'Chennai', 'Tamil Nadu', 'south', true, true, 3, 1, 0],
    ['560001', 'Bengaluru', 'Karnataka', 'south', true, true, 3, 2, 0],
    ['400001', 'Mumbai', 'Maharashtra', 'metro', true, true, 4, 2, 0],
    ['110001', 'New Delhi', 'Delhi', 'metro', true, true, 5, 2, 0],
    ['700001', 'Kolkata', 'West Bengal', 'metro', true, false, 5, 3, 15],
    ['799999', 'Remote Area', 'Tripura', 'rest_of_india', false, false, 9, 5, 50]
  ];
  for (const pin of pincodes) {
    await db.query(
      `INSERT INTO pincodes (pincode, city, state, zone, serviceable, cod_available, estimated_days_standard, estimated_days_express, surcharge_inr)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (pincode) DO NOTHING`,
      pin
    );
  }

  const coupons = [
    ['PONDY10', 'percentage', 10, 499, 300, null, 500, 3],
    ['FLAT100', 'flat', 100, 899, 100, null, 200, 1],
    ['FREESHIP', 'free_shipping', 0, 499, null, null, 1000, 5]
  ];
  for (const c of coupons) {
    await db.query(
      `INSERT INTO coupons (code, type, value, min_order_value, max_discount, expires_at, usage_limit, per_user_limit)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (code) DO NOTHING`,
      c
    );
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log('Seed completed.');
      return db.closeDb();
    })
    .catch(err => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase, hashPassword, SEED_PRODUCTS, COLOR_HEX, SIZES };
