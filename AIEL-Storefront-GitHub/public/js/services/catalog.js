(function (global) {
  'use strict';

  const Store = global.AIELStore;

  function listProducts(includeInactive) {
    const db = Store.load();
    return db.products.filter(function (p) {
      return includeInactive ? true : p.active !== false;
    });
  }

  function getProduct(idOrSlug) {
    const db = Store.load();
    return db.products.find(function (p) {
      return p.id === idOrSlug || p.slug === idOrSlug || String(p.tierIndex) === String(idOrSlug);
    }) || null;
  }

  function getVariant(productId, fit, color, size) {
    const db = Store.load();
    return db.variants.find(function (v) {
      return v.productId === productId && v.fit === fit && v.color === color && v.size === size;
    }) || null;
  }

  function getProductVariants(productId) {
    const db = Store.load();
    return db.variants.filter(function (v) { return v.productId === productId; });
  }

  function getStockForSelection(productId, fit, color, size) {
    const v = getVariant(productId, fit, color, size);
    if (!v || !v.active) return 0;
    return Math.max(0, Number(v.stockQty || 0));
  }

  function getLowStockAlerts() {
    const db = Store.load();
    return db.variants.filter(function (v) {
      const thresh = v.lowStockThreshold != null ? v.lowStockThreshold : db.settings.defaultLowStockThreshold;
      return v.active !== false && Number(v.stockQty) <= Number(thresh);
    });
  }

  function getEffectivePrice(product, variant) {
    if (variant && variant.priceOverride != null) return Number(variant.priceOverride);
    return Number(product ? product.cost : 0);
  }

  function assertAvailableStock(db, items) {
    const demandedByVariant = new Map();
    for (const item of items) {
      const product = db.products.find(function (p) { return p.id === item.productId || p.tierIndex === item.tier; });
      if (!product || product.active === false) {
        throw new Error('Selected product is currently unavailable.');
      }
      const variant = db.variants.find(function (v) {
        return v.productId === product.id && v.fit === item.fit && v.color === item.color && v.size === item.size;
      });
      if (!variant || variant.active === false) {
        throw new Error(`Variant unavailable: ${product.name} (${item.fit}, ${item.color}, ${item.size}).`);
      }
      const qty = Number(item.qty || 0);
      if (!Number.isInteger(qty) || qty <= 0) {
        throw new Error('Invalid item quantity.');
      }
      const nextTotal = (demandedByVariant.get(variant.id) || 0) + qty;
      demandedByVariant.set(variant.id, nextTotal);
      if (nextTotal > Number(variant.stockQty || 0)) {
        const left = Number(variant.stockQty || 0);
        throw new Error(
          left === 0
            ? `${product.name} (${item.color} · ${item.fit} · ${item.size}) is out of stock.`
            : `Only ${left} left for ${product.name} (${item.color} · ${item.fit} · ${item.size}).`
        );
      }
    }
    return demandedByVariant;
  }

  function deductStockInTx(db, items) {
    const demanded = assertAvailableStock(db, items);
    demanded.forEach(function (qty, variantId) {
      const v = db.variants.find(function (x) { return x.id === variantId; });
      v.stockQty = Number(v.stockQty) - qty;
      v.updatedAt = new Date().toISOString();
    });
  }

  function restoreStockInTx(db, orderItems) {
    for (const item of orderItems) {
      const v = db.variants.find(function (x) {
        return x.id === item.variantId ||
          (x.productId === item.productId && x.fit === item.fit && x.color === item.color && x.size === item.size);
      });
      if (v) {
        v.stockQty = Number(v.stockQty || 0) + Number(item.qty || 0);
        v.updatedAt = new Date().toISOString();
      }
    }
  }

  function getRelatedProducts(productId, limit) {
    const db = Store.load();
    const target = getProduct(productId);
    if (!target) return [];
    const active = db.products.filter(function (p) { return p.active !== false && p.id !== target.id; });
    const manual = (target.relatedIds || [])
      .map(function (id) { return active.find(function (p) { return p.id === id; }); })
      .filter(Boolean);
    const seen = new Set(manual.map(function (p) { return p.id; }));
    // Fallback by shared category or overlapping tags
    const tagMatches = active.filter(function (p) {
      if (seen.has(p.id)) return false;
      const sameCat = p.category && target.category && p.category === target.category;
      const sharedTag = (p.tags || []).some(function (t) { return (target.tags || []).includes(t); });
      return sameCat || sharedTag;
    });
    const combined = manual.concat(tagMatches).concat(active.filter(function (p) {
      return !seen.has(p.id) && !tagMatches.includes(p);
    }));
    return combined.slice(0, limit || 3);
  }

  function getFrequentlyBoughtTogether(anchorIds, excludeIds, limit) {
    const db = Store.load();
    const active = db.products.filter(function (p) { return p.active !== false; });
    const anchors = (Array.isArray(anchorIds) ? anchorIds : [anchorIds]).filter(Boolean);
    const exclude = new Set(excludeIds || []);
    const ranked = [];
    const seen = new Set();

    anchors.forEach(function (aid) {
      const prod = active.find(function (p) { return p.id === aid; });
      if (!prod) return;
      (prod.fbtIds || prod.relatedIds || []).forEach(function (cid) {
        if (exclude.has(cid) || seen.has(cid)) return;
        const match = active.find(function (p) { return p.id === cid; });
        if (match) {
          seen.add(cid);
          ranked.push(match);
        }
      });
    });

    active.forEach(function (p) {
      if (!exclude.has(p.id) && !seen.has(p.id)) {
        seen.add(p.id);
        ranked.push(p);
      }
    });
    return ranked.slice(0, limit || 2);
  }

  // Admin Product & Variant CRUD
  function saveProduct(input) {
    return Store.transact(function (db) {
      const id = String(input.id || input.slug || Store.uid('prod')).trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
      const existing = db.products.find(function (p) { return p.id === id; });
      const fits = Array.isArray(input.fits) && input.fits.length ? input.fits : ['Regular'];
      const palette = Array.isArray(input.palette) && input.palette.length ? input.palette : ['Black', 'White'];
      const pos = Array.isArray(input.pos) && input.pos.length ? input.pos : ['Centre front', 'Back', 'Left chest'];
      const record = {
        id: id,
        slug: String(input.slug || id).trim().toLowerCase(),
        tierIndex: existing ? existing.tierIndex : db.products.length,
        name: String(input.name || '').trim(),
        print: String(input.print || 'A4 print').trim(),
        format: String(input.format || 'A4').trim(),
        cm: String(input.cm || '21 × 29.7 cm').trim(),
        cost: Math.max(0, Number(input.cost || 0)),
        description: String(input.description || '').trim(),
        weight: String(input.weight || '180–200 GSM').trim(),
        weightGrams: Math.max(50, Number(input.weightGrams || 220)),
        hsnCode: String(input.hsnCode || '6109').trim(),
        gstRate: Math.max(0, Number(input.gstRate != null ? input.gstRate : 5)),
        category: String(input.category || 'Custom Tees').trim(),
        tags: Array.isArray(input.tags) ? input.tags : String(input.tags || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
        fits: fits,
        palette: palette,
        pos: pos,
        imageUrl: String(input.imageUrl || (existing && existing.imageUrl) || 'assets/collection.webp').trim(),
        picClass: existing ? existing.picClass : '',
        sample: String(input.sample || input.name || '').trim(),
        tip: String(input.tip || '').trim(),
        relatedIds: Array.isArray(input.relatedIds) ? input.relatedIds : [],
        fbtIds: Array.isArray(input.fbtIds) ? input.fbtIds : [],
        active: input.active !== false
      };
      if (!record.name) throw new Error('Product name is required.');

      if (existing) {
        Object.assign(existing, record);
      } else {
        db.products.push(record);
      }

      // Ensure variants exist for every fit × color × size combination
      const defaultStock = Number(input.initialStock != null ? input.initialStock : 15);
      const defaultThresh = Number(db.settings.defaultLowStockThreshold || 5);
      fits.forEach(function (fit) {
        palette.forEach(function (color) {
          Store.SIZES.forEach(function (size) {
            const found = db.variants.find(function (v) {
              return v.productId === id && v.fit === fit && v.color === color && v.size === size;
            });
            if (!found) {
              const sku = `${id}-${fit.slice(0, 3)}-${color.replace(/\s+/g, '')}-${size}`.toUpperCase();
              db.variants.push({
                id: sku,
                productId: id,
                fit: fit,
                color: color,
                size: size,
                sku: sku,
                stockQty: defaultStock,
                lowStockThreshold: defaultThresh,
                priceOverride: null,
                active: true
              });
            }
          });
        });
      });

      return record;
    });
  }

  function deleteProduct(productId) {
    return Store.transact(function (db) {
      const hasOrders = db.orders.some(function (o) {
        return o.items.some(function (i) { return i.productId === productId; });
      });
      if (hasOrders) {
        const p = db.products.find(function (x) { return x.id === productId; });
        if (p) p.active = false;
        return { archived: true };
      }
      db.products = db.products.filter(function (x) { return x.id !== productId; });
      db.variants = db.variants.filter(function (v) { return v.productId !== productId; });
      db.wishlists = db.wishlists.filter(function (w) { return w.productId !== productId; });
      return { deleted: true };
    });
  }

  function updateVariantStock(variantId, stockQty, lowStockThreshold, priceOverride) {
    return Store.transact(function (db) {
      const v = db.variants.find(function (x) { return x.id === variantId; });
      if (!v) throw new Error('Variant not found.');
      const nextStock = Number(stockQty);
      if (!Number.isInteger(nextStock) || nextStock < 0) throw new Error('Stock must be a non-negative integer.');
      v.stockQty = nextStock;
      if (lowStockThreshold !== undefined && lowStockThreshold !== '') {
        v.lowStockThreshold = Math.max(0, Number(lowStockThreshold));
      }
      if (priceOverride !== undefined) {
        v.priceOverride = priceOverride === '' || priceOverride === null ? null : Math.max(0, Number(priceOverride));
      }
      v.updatedAt = new Date().toISOString();
      return v;
    });
  }

  global.AIELCatalog = {
    listProducts,
    getProduct,
    getVariant,
    getProductVariants,
    getStockForSelection,
    getLowStockAlerts,
    getEffectivePrice,
    assertAvailableStock,
    deductStockInTx,
    restoreStockInTx,
    getRelatedProducts,
    getFrequentlyBoughtTogether,
    saveProduct,
    deleteProduct,
    updateVariantStock
  };
})(window);
