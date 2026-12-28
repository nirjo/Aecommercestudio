'use strict';
const db = require('../db');
const { sendJson, sendError } = require('../http-utils');

async function getProductBundle(productRow) {
  const variantsRes = await db.query(
    `SELECT id, sku, color, color_hex, size, fit, COALESCE(price_inr, $2) AS price_inr, stock, low_stock_threshold, is_active
     FROM product_variants
     WHERE product_id = $1 AND is_active = TRUE
     ORDER BY id ASC`,
    [productRow.id, productRow.base_price_inr]
  );

  const ratingRes = await db.query(
    `SELECT COUNT(*)::int AS count, COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float AS avg
     FROM reviews WHERE product_id = $1 AND status = 'approved'`,
    [productRow.id]
  );

  return {
    id: productRow.id,
    tierIndex: productRow.tier_index,
    slug: productRow.slug,
    name: productRow.name,
    category: productRow.category,
    description: productRow.description,
    printLabel: productRow.print_label,
    printFormat: productRow.print_format,
    printDimensionsCm: productRow.print_dimensions_cm,
    fabricWeight: productRow.fabric_weight,
    fits: productRow.fits_json || [],
    positions: productRow.positions_json || [],
    basePriceInr: Number(productRow.base_price_inr),
    hsnCode: productRow.hsn_code,
    gstRate: Number(productRow.gst_rate),
    weightGrams: Number(productRow.weight_grams),
    imageUrl: productRow.image_url,
    isActive: productRow.is_active,
    variants: variantsRes.rows.map(v => ({ ...v, price_inr: Number(v.price_inr) })),
    totalStock: variantsRes.rows.reduce((s, v) => s + Number(v.stock || 0), 0),
    rating: ratingRes.rows[0] || { count: 0, avg: 0 }
  };
}

function registerCatalogRoutes(router) {
  router.get('/api/products', async (req, res) => {
    const prods = await db.query(
      `SELECT * FROM products WHERE is_active = TRUE ORDER BY COALESCE(tier_index, 999) ASC, id ASC`
    );
    const results = [];
    for (const row of prods.rows) {
      results.push(await getProductBundle(row));
    }
    sendJson(res, 200, { products: results });
  });

  router.get('/api/products/:key', async (req, res) => {
    const key = req.params.key;
    let prodRes;
    if (req.query.by === 'tier' && /^\d+$/.test(key)) {
      prodRes = await db.query(`SELECT * FROM products WHERE tier_index = $1 AND is_active = TRUE`, [Number(key)]);
    } else if (/^\d+$/.test(key)) {
      prodRes = await db.query(`SELECT * FROM products WHERE id = $1 AND is_active = TRUE`, [Number(key)]);
      if (!prodRes.rows.length) {
        prodRes = await db.query(`SELECT * FROM products WHERE tier_index = $1 AND is_active = TRUE`, [Number(key)]);
      }
    } else {
      prodRes = await db.query(`SELECT * FROM products WHERE slug = $1 AND is_active = TRUE`, [key]);
    }
    if (!prodRes.rows.length) {
      return sendError(res, 404, 'Product not found.', 'NOT_FOUND');
    }

    const product = await getProductBundle(prodRes.rows[0]);

    const relRes = await db.query(
      `SELECT pr.relation_type, p.*
       FROM product_relations pr
       JOIN products p ON p.id = pr.related_product_id
       WHERE pr.product_id = $1 AND p.is_active = TRUE
       ORDER BY pr.sort_order ASC, p.id ASC`,
      [product.id]
    );

    const related = [];
    const frequentlyBought = [];
    for (const r of relRes.rows) {
      const b = await getProductBundle(r);
      if (r.relation_type === 'frequently_bought') frequentlyBought.push(b);
      else related.push(b);
    }

    // Fallback category-based related products if no manual links exist
    if (related.length === 0) {
      const catRes = await db.query(
        `SELECT * FROM products WHERE id != $1 AND is_active = TRUE ORDER BY (category = $2) DESC, id ASC LIMIT 2`,
        [product.id, product.category]
      );
      for (const r of catRes.rows) related.push(await getProductBundle(r));
    }

    const revRes = await db.query(
      `SELECT r.id, r.rating, r.title, r.comment, r.created_at, u.name AS author_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.product_id = $1 AND r.status = 'approved'
       ORDER BY r.created_at DESC`,
      [product.id]
    );

    sendJson(res, 200, {
      product,
      related,
      frequentlyBought,
      reviews: revRes.rows
    });
  });
}

module.exports = { registerCatalogRoutes, getProductBundle };
