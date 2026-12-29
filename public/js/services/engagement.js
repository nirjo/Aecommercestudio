(function (global) {
  'use strict';

  const Store = global.AIELStore;
  const Auth = global.AIELAuth;

  // ---------------- WISHLIST ----------------
  function readGuestWishlist() {
    try {
      const raw = localStorage.getItem(Store.GUEST_WISHLIST_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeGuestWishlist(list) {
    try {
      localStorage.setItem(Store.GUEST_WISHLIST_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  function normalizeWishKey(item) {
    return [
      item.productId,
      item.variantFit || '',
      item.variantColor || '',
      item.variantSize || ''
    ].join('|');
  }

  function listWishlist() {
    const session = Auth.getSession();
    if (!session) return readGuestWishlist();
    return Store.load().wishlists.filter(function (w) { return w.userId === session.id; });
  }

  function isWishlisted(productId, variant) {
    const list = listWishlist();
    if (!variant) {
      return list.some(function (w) { return w.productId === productId; });
    }
    const targetKey = normalizeWishKey({
      productId: productId,
      variantFit: variant.fit || '',
      variantColor: variant.color || '',
      variantSize: variant.size || ''
    });
    return list.some(function (w) { return normalizeWishKey(w) === targetKey; });
  }

  function toggleWishlist(productId, variant) {
    const product = global.AIELCatalog.getProduct(productId);
    if (!product) throw new Error('Product not found.');
    const entry = {
      id: Store.uid('wl'),
      productId: product.id,
      variantFit: (variant && variant.fit) || '',
      variantColor: (variant && variant.color) || '',
      variantSize: (variant && variant.size) || '',
      createdAt: new Date().toISOString()
    };
    const key = normalizeWishKey(entry);
    const session = Auth.getSession();

    if (!session) {
      const guest = readGuestWishlist();
      const idx = variant
        ? guest.findIndex(function (w) { return normalizeWishKey(w) === key; })
        : guest.findIndex(function (w) { return w.productId === product.id; });
      let added;
      if (idx >= 0) {
        guest.splice(idx, 1);
        added = false;
      } else {
        guest.push(entry);
        added = true;
      }
      writeGuestWishlist(guest);
      global.dispatchEvent(new CustomEvent('aiel:wishlist-changed'));
      return { added: added, items: guest };
    }

    const result = Store.transact(function (db) {
      const idx = variant
        ? db.wishlists.findIndex(function (w) { return w.userId === session.id && normalizeWishKey(w) === key; })
        : db.wishlists.findIndex(function (w) { return w.userId === session.id && w.productId === product.id; });
      let added;
      if (idx >= 0) {
        db.wishlists.splice(idx, 1);
        added = false;
      } else {
        db.wishlists.push(Object.assign({ userId: session.id }, entry));
        added = true;
      }
      return { added: added, items: db.wishlists.filter(function (w) { return w.userId === session.id; }) };
    });
    global.dispatchEvent(new CustomEvent('aiel:wishlist-changed'));
    return result;
  }

  function removeWishlistItem(wishlistId) {
    const session = Auth.getSession();
    if (!session) {
      const next = readGuestWishlist().filter(function (w) { return w.id !== wishlistId; });
      writeGuestWishlist(next);
      global.dispatchEvent(new CustomEvent('aiel:wishlist-changed'));
      return;
    }
    Store.transact(function (db) {
      db.wishlists = db.wishlists.filter(function (w) {
        return !(w.id === wishlistId && w.userId === session.id);
      });
    });
    global.dispatchEvent(new CustomEvent('aiel:wishlist-changed'));
  }

  function mergeGuestToUser(userId) {
    const guest = readGuestWishlist();
    if (!guest.length) return;
    Store.transact(function (db) {
      const existingKeys = new Set(
        db.wishlists
          .filter(function (w) { return w.userId === userId; })
          .map(normalizeWishKey)
      );
      guest.forEach(function (item) {
        const key = normalizeWishKey(item);
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          db.wishlists.push(Object.assign({}, item, { id: Store.uid('wl'), userId: userId }));
        }
      });
    });
    localStorage.removeItem(Store.GUEST_WISHLIST_KEY);
    global.dispatchEvent(new CustomEvent('aiel:wishlist-changed'));
  }

  // ---------------- COUPONS ----------------
  function getGuestKey() {
    let key = localStorage.getItem('aiel-guest-id-v1');
    if (!key) {
      key = Store.uid('gst');
      localStorage.setItem('aiel-guest-id-v1', key);
    }
    return key;
  }

  function validateCoupon(codeInput, subtotal, shippingAmount, guestEmail) {
    const code = String(codeInput || '').trim().toUpperCase();
    if (!code) return { valid: false, error: 'Enter a promo code first.' };
    const db = Store.load();
    const coupon = db.coupons.find(function (c) { return c.code.toUpperCase() === code; });
    if (!coupon) return { valid: false, error: `Coupon "${code}" was not found.` };
    if (!coupon.active) return { valid: false, error: `Coupon "${code}" is no longer active.` };
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
      return { valid: false, error: `Coupon "${code}" expired on ${new Date(coupon.expiresAt).toLocaleDateString('en-IN')}.` };
    }
    if (Number(subtotal) < Number(coupon.minOrderValue || 0)) {
      const shortfall = Store.round2(Number(coupon.minOrderValue) - Number(subtotal));
      return {
        valid: false,
        error: `Minimum order of ${Store.formatINR(coupon.minOrderValue)} required for ${code} (add ${Store.formatINR(shortfall)} more).`
      };
    }
    if (coupon.usageLimit != null && Number(coupon.usageCount || 0) >= Number(coupon.usageLimit)) {
      return { valid: false, error: `Coupon "${code}" has reached its overall usage limit.` };
    }

    const session = Auth.getSession();
    const userIdentifier = session
      ? session.id
      : (String(guestEmail || '').trim().toLowerCase() || getGuestKey());

    const usedByUser = db.couponUsages.filter(function (u) {
      return u.couponId === coupon.id && (
        u.userId === (session && session.id) ||
        u.userIdentifier === userIdentifier ||
        (session && u.userIdentifier === session.email)
      );
    }).length;

    if (coupon.perUserLimit != null && usedByUser >= Number(coupon.perUserLimit)) {
      return {
        valid: false,
        error: `You have already used "${code}" the maximum (${coupon.perUserLimit}) time${coupon.perUserLimit > 1 ? 's' : ''}.`
      };
    }

    let discountAmount = 0;
    let freeShipping = false;
    if (coupon.type === 'percentage') {
      discountAmount = Store.round2((Number(subtotal) * Number(coupon.value)) / 100);
      if (coupon.maxDiscount != null) {
        discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
      }
      discountAmount = Math.min(discountAmount, Number(subtotal));
    } else if (coupon.type === 'flat') {
      discountAmount = Math.min(Number(coupon.value), Number(subtotal));
    } else if (coupon.type === 'free_shipping') {
      freeShipping = true;
      discountAmount = 0;
    }

    return {
      valid: true,
      coupon: coupon,
      code: coupon.code,
      type: coupon.type,
      discountAmount: Store.round2(discountAmount),
      freeShipping: freeShipping,
      shippingSaved: freeShipping ? Number(shippingAmount || 0) : 0,
      userIdentifier: userIdentifier
    };
  }

  function listCoupons() {
    return Store.load().coupons;
  }

  function saveCoupon(input) {
    return Store.transact(function (db) {
      const code = String(input.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (!code) throw new Error('Coupon code is required (alphanumeric).');
      const duplicate = db.coupons.find(function (c) { return c.code === code && c.id !== input.id; });
      if (duplicate) throw new Error(`Coupon "${code}" already exists.`);
      const record = {
        id: input.id || Store.uid('cpn'),
        code: code,
        type: ['percentage', 'flat', 'free_shipping'].includes(input.type) ? input.type : 'flat',
        value: Math.max(0, Number(input.value || 0)),
        minOrderValue: Math.max(0, Number(input.minOrderValue || 0)),
        maxDiscount: input.maxDiscount === '' || input.maxDiscount == null ? null : Math.max(0, Number(input.maxDiscount)),
        expiresAt: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
        usageLimit: input.usageLimit === '' || input.usageLimit == null ? null : Math.max(1, Number(input.usageLimit)),
        perUserLimit: Math.max(1, Number(input.perUserLimit || 1)),
        usageCount: Number(input.usageCount || 0),
        active: input.active !== false
      };
      const existing = db.coupons.find(function (c) { return c.id === record.id; });
      if (existing) {
        record.usageCount = existing.usageCount;
        Object.assign(existing, record);
        return existing;
      }
      db.coupons.push(record);
      return record;
    });
  }

  function deleteCoupon(couponId) {
    Store.transact(function (db) {
      db.coupons = db.coupons.filter(function (c) { return c.id !== couponId; });
    });
  }

  // ---------------- REVIEWS ----------------
  function getProductRating(productId) {
    const db = Store.load();
    const approved = db.reviews.filter(function (r) {
      return r.productId === productId && r.status === 'approved';
    });
    const count = approved.length;
    const sum = approved.reduce(function (acc, r) { return acc + Number(r.rating || 0); }, 0);
    return {
      average: count ? Store.round2(sum / count) : 0,
      count: count,
      reviews: approved.sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); })
    };
  }

  function getEligibleOrdersForReview(userId, productId) {
    if (!userId) return [];
    const db = Store.load();
    return db.orders.filter(function (o) {
      if (o.userId !== userId || o.status !== 'delivered') return false;
      const containsProduct = o.items.some(function (i) { return i.productId === productId; });
      if (!containsProduct) return false;
      const alreadyReviewed = db.reviews.some(function (r) {
        return r.userId === userId && r.orderId === o.id && r.productId === productId;
      });
      return !alreadyReviewed;
    });
  }

  function submitReview(payload) {
    const session = Auth.getSession();
    if (!session) throw new Error('Please sign in to leave a verified review.');
    const rating = Number(payload.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Select a rating between 1 and 5 stars.');
    }
    const body = String(payload.body || '').trim();
    if (body.length < 5) throw new Error('Please write at least a short review (5+ characters).');

    return Store.transact(function (db) {
      const eligible = db.orders.filter(function (o) {
        return o.userId === session.id &&
          o.status === 'delivered' &&
          o.items.some(function (i) { return i.productId === payload.productId; }) &&
          !db.reviews.some(function (r) {
            return r.userId === session.id && r.orderId === o.id && r.productId === payload.productId;
          });
      });
      const targetOrder = payload.orderId
        ? eligible.find(function (o) { return o.id === payload.orderId; })
        : eligible[0];

      if (!targetOrder) {
        throw new Error('Reviews are unlocked after an order containing this product is delivered.');
      }

      const rev = {
        id: Store.uid('rev'),
        productId: payload.productId,
        userId: session.id,
        userName: session.name,
        orderId: targetOrder.id,
        rating: rating,
        title: String(payload.title || '').trim(),
        body: body,
        status: 'pending',
        createdAt: new Date().toISOString()
      };
      db.reviews.push(rev);
      return rev;
    });
  }

  function moderateReview(reviewId, action) {
    return Store.transact(function (db) {
      if (action === 'delete') {
        db.reviews = db.reviews.filter(function (r) { return r.id !== reviewId; });
        return null;
      }
      const rev = db.reviews.find(function (r) { return r.id === reviewId; });
      if (!rev) throw new Error('Review not found.');
      if (!['pending', 'approved', 'hidden'].includes(action)) throw new Error('Invalid review status.');
      rev.status = action;
      return rev;
    });
  }

  global.AIELWishlist = {
    listWishlist,
    isWishlisted,
    toggleWishlist,
    removeWishlistItem,
    mergeGuestToUser
  };

  global.AIELCoupons = {
    validateCoupon,
    listCoupons,
    saveCoupon,
    deleteCoupon
  };

  global.AIELReviews = {
    getProductRating,
    getEligibleOrdersForReview,
    submitReview,
    moderateReview
  };
})(window);
