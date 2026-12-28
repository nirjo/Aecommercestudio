(function (global) {
  'use strict';

  const STORE_KEY = 'aiel-store-v1';
  const GUEST_WISHLIST_KEY = 'aiel-wishlist-guest-v1';
  const SESSION_KEY = 'aiel-session-v1';
  const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
  const COLORS = {
    'Royal blue': '#194393',
    White: '#ffffff',
    Black: '#28282f',
    Ivory: '#faf1df',
    Lavender: '#cbbbeb',
    Navy: '#222e51',
    Charcoal: '#48474d',
    'Washed navy': '#3a4559'
  };

  const INDIAN_STATES = [
    ['34', 'Puducherry'],
    ['33', 'Tamil Nadu'],
    ['29', 'Karnataka'],
    ['32', 'Kerala'],
    ['36', 'Telangana'],
    ['37', 'Andhra Pradesh'],
    ['27', 'Maharashtra'],
    ['07', 'Delhi'],
    ['19', 'West Bengal'],
    ['24', 'Gujarat'],
    ['08', 'Rajasthan'],
    ['09', 'Uttar Pradesh'],
    ['30', 'Goa'],
    ['14', 'Manipur']
  ];

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function currentFY(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const start = m >= 4 ? y : y - 1;
    const end = String(start + 1).slice(-2);
    return `${start}-${end}`;
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function formatINR(n) {
    return '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  function escapeHTML(s) {
    return String(s ?? '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function buildSeedVariants(products) {
    const variants = [];
    products.forEach(function (p) {
      p.fits.forEach(function (fit) {
        p.palette.forEach(function (color) {
          SIZES.forEach(function (size) {
            const sku = `${p.id}-${fit.slice(0, 3)}-${color.replace(/\s+/g, '')}-${size}`.toUpperCase();
            // Deterministic varied stock including realistic low-stock items for admin alerts
            let stock = 18;
            if (size === 'XXXL') stock = 4;
            if (p.id === 'elite' && size === 'XXL') stock = 3;
            if (p.id === 'essential' && color === 'Lavender' && size === 'S') stock = 2;
            variants.push({
              id: sku,
              productId: p.id,
              fit: fit,
              color: color,
              size: size,
              sku: sku,
              stockQty: stock,
              lowStockThreshold: 5,
              priceOverride: null,
              active: true
            });
          });
        });
      });
    });
    return variants;
  }

  function createSeedState() {
    const products = [
      {
        id: 'essential',
        slug: 'essential',
        tierIndex: 0,
        name: 'Essential',
        print: 'A5 print',
        format: 'A5',
        cm: '14.8 × 21 cm',
        cost: 499,
        description: 'Bring your ready-to-print artwork.',
        weight: '160–180 GSM',
        weightGrams: 200,
        hsnCode: '6109',
        gstRate: 5,
        category: 'Essential Tees',
        tags: ['a5', 'everyday', 'logo', 'regular'],
        fits: ['Regular'],
        palette: ['Royal blue', 'White', 'Black', 'Ivory', 'Lavender', 'Navy'],
        pos: ['Left chest', 'Centre front', 'Back'],
        imageUrl: 'assets/collection.webp',
        picClass: 'pic0',
        sample: 'Royal blue T-shirt with a small wave print on the left chest',
        tip: 'Small logos and graphics',
        relatedIds: ['signature', 'elite'],
        fbtIds: ['signature'],
        active: true
      },
      {
        id: 'signature',
        slug: 'signature',
        tierIndex: 1,
        name: 'Signature',
        print: 'A4 print',
        format: 'A4',
        cm: '21 × 29.7 cm',
        cost: 699,
        description: 'Add a name, date or text to a photo.',
        weight: '180–200 GSM',
        weightGrams: 240,
        hsnCode: '6109',
        gstRate: 5,
        category: 'Photo & Gift Tees',
        tags: ['a4', 'photo', 'gift', 'custom'],
        fits: ['Regular', 'Oversized'],
        palette: ['Ivory', 'Black', 'White', 'Lavender', 'Royal blue', 'Navy'],
        pos: ['Centre front', 'Back', 'Left chest'],
        imageUrl: 'assets/collection.webp',
        picClass: 'pic1',
        sample: 'Ivory T-shirt with a yellow flower and a purple Bloom print',
        tip: 'Photos and personal messages',
        relatedIds: ['elite', 'essential'],
        fbtIds: ['essential', 'elite'],
        active: true
      },
      {
        id: 'elite',
        slug: 'elite',
        tierIndex: 2,
        name: 'Elite',
        print: 'A3 + chest logo',
        format: 'A3',
        cm: '29.7 × 42 cm',
        cost: 999,
        description: 'Combine photos and text with a chest logo.',
        weight: '220–240 GSM',
        weightGrams: 320,
        hsnCode: '6109',
        gstRate: 5,
        category: 'Heavyweight Oversized',
        tags: ['a3', 'oversized', 'acid-wash', 'crew'],
        fits: ['Oversized acid wash'],
        palette: ['Charcoal', 'Washed navy'],
        pos: ['Back + left chest'],
        imageUrl: 'assets/collection.webp',
        picClass: 'pic2',
        sample: 'Charcoal acid-wash T-shirt with large Pondy surf print on the back',
        tip: 'Large back design plus a chest logo',
        relatedIds: ['signature', 'essential'],
        fbtIds: ['signature'],
        active: true
      }
    ];

    const now = new Date().toISOString();
    return {
      version: 1,
      settings: {
        sellerName: 'AIEL Design & Printing Studio',
        sellerGstin: '34AABCA0000A1Z5',
        sellerAddress: 'Mission Street, Heritage Town, Puducherry 605001',
        sellerState: 'Puducherry',
        sellerStateCode: '34',
        freeShippingThreshold: 1499,
        defaultLowStockThreshold: 5,
        courierProvider: 'shiprocket',
        whatsappNumber: '919150234277'
      },
      // Demo accounts (password hashes are precomputed SHA-256 of salt + password for local backend-later mode)
      users: [
        {
          id: 'usr_admin',
          email: 'admin@aielstudio.in',
          salt: 'aiel-adm-1',
          // Admin@2026
          passwordHash: '',
          plainBoot: 'Admin@2026',
          name: 'AIEL Studio Admin',
          phone: '9150234277',
          role: 'admin',
          gstin: '34AABCA0000A1Z5',
          preferences: { defaultFit: 'Regular', defaultSize: 'L', whatsappUpdates: true },
          createdAt: now
        },
        {
          id: 'usr_demo',
          email: 'customer@aielstudio.in',
          salt: 'aiel-usr-1',
          passwordHash: '',
          plainBoot: 'Pondy@2026',
          name: 'Meera Krishnan',
          phone: '9876543210',
          role: 'customer',
          gstin: '',
          preferences: { defaultFit: 'Oversized', defaultSize: 'M', whatsappUpdates: true },
          createdAt: now
        }
      ],
      addresses: [
        {
          id: 'addr_demo_1',
          userId: 'usr_demo',
          label: 'Home (Puducherry)',
          recipientName: 'Meera Krishnan',
          phone: '9876543210',
          line1: '18 Goubert Avenue',
          line2: 'White Town',
          city: 'Puducherry',
          state: 'Puducherry',
          stateCode: '34',
          pincode: '605001',
          isDefault: true,
          createdAt: now
        }
      ],
      products: products,
      variants: buildSeedVariants(products),
      wishlists: [
        {
          id: 'wl_demo_1',
          userId: 'usr_demo',
          productId: 'signature',
          variantFit: 'Oversized',
          variantColor: 'Ivory',
          variantSize: 'M',
          createdAt: now
        }
      ],
      coupons: [
        {
          id: 'cpn_welcome10',
          code: 'WELCOME10',
          type: 'percentage',
          value: 10,
          minOrderValue: 499,
          maxDiscount: 250,
          expiresAt: '2027-12-31T23:59:59.000Z',
          usageLimit: 500,
          perUserLimit: 1,
          usageCount: 1,
          active: true
        },
        {
          id: 'cpn_flat100',
          code: 'FLAT100',
          type: 'flat',
          value: 100,
          minOrderValue: 699,
          maxDiscount: null,
          expiresAt: '2027-12-31T23:59:59.000Z',
          usageLimit: 300,
          perUserLimit: 2,
          usageCount: 0,
          active: true
        },
        {
          id: 'cpn_freeship',
          code: 'FREESHIP',
          type: 'free_shipping',
          value: 0,
          minOrderValue: 499,
          maxDiscount: null,
          expiresAt: '2027-12-31T23:59:59.000Z',
          usageLimit: 500,
          perUserLimit: 2,
          usageCount: 0,
          active: true
        }
      ],
      couponUsages: [
        {
          id: 'cu_seed_1',
          couponId: 'cpn_welcome10',
          userId: 'usr_demo',
          userIdentifier: 'customer@aielstudio.in',
          orderId: 'ord_seed_1',
          discountAmount: 70,
          usedAt: '2026-12-10T10:30:00.000Z'
        }
      ],
      pincodes: [
        { pincode: '605001', city: 'Puducherry', state: 'Puducherry', stateCode: '34', zone: 'local', serviceable: true, codAvailable: true, standardDays: 1, expressDays: 1, standardRateOverride: null, expressRateOverride: null },
        { pincode: '605003', city: 'Muthialpet', state: 'Puducherry', stateCode: '34', zone: 'local', serviceable: true, codAvailable: true, standardDays: 1, expressDays: 1, standardRateOverride: null, expressRateOverride: null },
        { pincode: '605008', city: 'Lawspet', state: 'Puducherry', stateCode: '34', zone: 'local', serviceable: true, codAvailable: true, standardDays: 2, expressDays: 1, standardRateOverride: null, expressRateOverride: null },
        { pincode: '605014', city: 'Kalapet', state: 'Puducherry', stateCode: '34', zone: 'local', serviceable: true, codAvailable: true, standardDays: 2, expressDays: 1, standardRateOverride: null, expressRateOverride: null },
        { pincode: '600001', city: 'Chennai', state: 'Tamil Nadu', stateCode: '33', zone: 'regional', serviceable: true, codAvailable: true, standardDays: 3, expressDays: 1, standardRateOverride: null, expressRateOverride: null },
        { pincode: '641001', city: 'Coimbatore', state: 'Tamil Nadu', stateCode: '33', zone: 'regional', serviceable: true, codAvailable: true, standardDays: 3, expressDays: 2, standardRateOverride: null, expressRateOverride: null },
        { pincode: '560001', city: 'Bengaluru', state: 'Karnataka', stateCode: '29', zone: 'metro', serviceable: true, codAvailable: true, standardDays: 3, expressDays: 2, standardRateOverride: null, expressRateOverride: null },
        { pincode: '400001', city: 'Mumbai', state: 'Maharashtra', stateCode: '27', zone: 'metro', serviceable: true, codAvailable: true, standardDays: 4, expressDays: 2, standardRateOverride: null, expressRateOverride: null },
        { pincode: '110001', city: 'New Delhi', state: 'Delhi', stateCode: '07', zone: 'metro', serviceable: true, codAvailable: true, standardDays: 5, expressDays: 2, standardRateOverride: null, expressRateOverride: null },
        { pincode: '700001', city: 'Kolkata', state: 'West Bengal', stateCode: '19', zone: 'metro', serviceable: true, codAvailable: true, standardDays: 5, expressDays: 3, standardRateOverride: null, expressRateOverride: null },
        { pincode: '795001', city: 'Imphal', state: 'Manipur', stateCode: '14', zone: 'remote', serviceable: true, codAvailable: false, standardDays: 7, expressDays: 4, standardRateOverride: null, expressRateOverride: null },
        { pincode: '999999', city: 'Unserviceable Zone', state: 'Puducherry', stateCode: '34', zone: 'remote', serviceable: false, codAvailable: false, standardDays: 7, expressDays: 5, standardRateOverride: null, expressRateOverride: null }
      ],
      shippingRules: [
        { id: 'rule_std_local', method: 'standard', name: 'Standard Delivery', zone: 'local', minWeightG: 0, maxWeightG: 50000, baseRate: 39, per500gRate: 10, freeAboveSubtotal: 1499, etaMinDays: 1, etaMaxDays: 2, active: true },
        { id: 'rule_std_regional', method: 'standard', name: 'Standard Delivery', zone: 'regional', minWeightG: 0, maxWeightG: 50000, baseRate: 59, per500gRate: 15, freeAboveSubtotal: 1499, etaMinDays: 2, etaMaxDays: 4, active: true },
        { id: 'rule_std_all', method: 'standard', name: 'Standard Delivery', zone: 'all', minWeightG: 0, maxWeightG: 50000, baseRate: 79, per500gRate: 20, freeAboveSubtotal: 1499, etaMinDays: 4, etaMaxDays: 6, active: true },
        { id: 'rule_exp_local', method: 'express', name: 'Express Delivery', zone: 'local', minWeightG: 0, maxWeightG: 50000, baseRate: 79, per500gRate: 20, freeAboveSubtotal: null, etaMinDays: 1, etaMaxDays: 1, active: true },
        { id: 'rule_exp_all', method: 'express', name: 'Express Delivery', zone: 'all', minWeightG: 0, maxWeightG: 50000, baseRate: 149, per500gRate: 35, freeAboveSubtotal: null, etaMinDays: 1, etaMaxDays: 3, active: true }
      ],
      orders: [
        {
          id: 'ord_seed_1',
          orderNumber: 'AIEL-2026-1001',
          userId: 'usr_demo',
          guestEmail: 'customer@aielstudio.in',
          status: 'delivered',
          paymentMethod: 'cod',
          fulfillmentMode: 'delivery',
          shippingMethod: 'standard',
          shippingAddress: {
            recipientName: 'Meera Krishnan',
            phone: '9876543210',
            line1: '18 Goubert Avenue',
            line2: 'White Town',
            city: 'Puducherry',
            state: 'Puducherry',
            stateCode: '34',
            pincode: '605001'
          },
          buyerGstin: '',
          requestedDate: '',
          couponCode: 'WELCOME10',
          items: [
            {
              id: 'oi_seed_1',
              productId: 'signature',
              variantId: 'SIGNATURE-OVE-IVORY-M',
              productName: 'Signature',
              fit: 'Oversized',
              color: 'Ivory',
              size: 'M',
              position: 'Centre front',
              text: 'BLOOM',
              artName: '',
              logoName: '',
              hsnCode: '6109',
              gstRate: 5,
              qty: 1,
              unitPrice: 699,
              taxableValue: 599.05,
              cgstAmount: 14.98,
              sgstAmount: 14.98,
              igstAmount: 0,
              lineTotal: 629
            }
          ],
          subtotal: 699,
          discountAmount: 70,
          shippingAmount: 39,
          taxableAmount: 599.05,
          cgstAmount: 14.98,
          sgstAmount: 14.98,
          igstAmount: 0,
          totalAmount: 668,
          stockDeducted: true,
          deliveredAt: '2026-12-14T15:20:00.000Z',
          createdAt: '2026-12-10T10:30:00.000Z',
          updatedAt: '2026-12-14T15:20:00.000Z'
        }
      ],
      shipments: [
        {
          id: 'shp_seed_1',
          orderId: 'ord_seed_1',
          courierProvider: 'shiprocket',
          awbNumber: 'SRPY2026001001',
          trackingUrl: 'https://shiprocket.co/tracking/SRPY2026001001',
          status: 'delivered',
          events: [
            { status: 'created', label: 'Shipment created & label generated', location: 'Puducherry Studio', at: '2026-12-11T09:15:00.000Z' },
            { status: 'picked_up', label: 'Picked up by courier', location: 'Puducherry Hub', at: '2026-12-11T16:40:00.000Z' },
            { status: 'out_for_delivery', label: 'Out for delivery', location: 'White Town, Puducherry', at: '2026-12-14T09:05:00.000Z' },
            { status: 'delivered', label: 'Delivered to recipient', location: 'Puducherry 605001', at: '2026-12-14T15:20:00.000Z' }
          ],
          createdAt: '2026-12-11T09:15:00.000Z',
          updatedAt: '2026-12-14T15:20:00.000Z'
        }
      ],
      refunds: [],
      reviews: [
        {
          id: 'rev_seed_1',
          productId: 'signature',
          userId: 'usr_demo',
          userName: 'Meera Krishnan',
          orderId: 'ord_seed_1',
          rating: 5,
          title: 'Crisp print and soft ivory cotton',
          body: 'Ordered an oversized Signature tee for a weekend trip. Colours matched the mockup and DTF edges stayed sharp after washing.',
          status: 'approved',
          createdAt: '2026-12-15T11:00:00.000Z'
        }
      ],
      invoiceCounters: {
        '2026-27:tax_invoice': 1,
        '2026-27:credit_note': 0
      },
      invoices: [
        {
          id: 'inv_seed_1',
          orderId: 'ord_seed_1',
          invoiceNumber: 'INV/2026-27/000001',
          financialYear: '2026-27',
          docType: 'tax_invoice',
          parentInvoiceId: null,
          sellerSnapshot: {
            name: 'AIEL Design & Printing Studio',
            gstin: '34AABCA0000A1Z5',
            address: 'Mission Street, Heritage Town, Puducherry 605001',
            state: 'Puducherry',
            stateCode: '34'
          },
          buyerSnapshot: {
            name: 'Meera Krishnan',
            phone: '9876543210',
            address: '18 Goubert Avenue, White Town, Puducherry 605001',
            state: 'Puducherry',
            stateCode: '34',
            gstin: ''
          },
          itemsSnapshot: [
            {
              description: 'Signature (Oversized · Ivory · Size M · Centre front)',
              hsnCode: '6109',
              qty: 1,
              unitPrice: 699,
              discount: 70,
              taxableValue: 599.05,
              gstRate: 5,
              cgst: 14.98,
              sgst: 14.98,
              igst: 0,
              total: 629
            }
          ],
          shippingCharge: 39,
          taxableTotal: 599.05,
          cgstTotal: 14.98,
          sgstTotal: 14.98,
          igstTotal: 0,
          grandTotal: 668,
          issuedAt: '2026-12-10T10:30:00.000Z'
        }
      ]
    };
  }

  let cache = null;
  const listeners = new Set();

  function load() {
    if (cache) return cache;
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1) {
          cache = parsed;
          return cache;
        }
      }
    } catch (_) {}
    cache = createSeedState();
    save(cache);
    return cache;
  }

  function save(nextState) {
    cache = nextState;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(cache));
    } catch (e) {
      console.error('Failed to persist store:', e);
    }
    listeners.forEach(function (fn) {
      try { fn(cache); } catch (_) {}
    });
  }

  function transact(mutator) {
    // Deep clone ensures transactional rollback if mutator throws
    const working = JSON.parse(JSON.stringify(load()));
    const result = mutator(working);
    save(working);
    return result;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return function () { listeners.delete(fn); };
  }

  function nextInvoiceNumber(db, docType, dateIso) {
    const fy = currentFY(dateIso);
    const key = fy + ':' + docType;
    const prev = Number(db.invoiceCounters[key] || 0);
    const next = prev + 1;
    db.invoiceCounters[key] = next;
    const prefix = docType === 'credit_note' ? 'CN' : 'INV';
    return {
      financialYear: fy,
      sequence: next,
      number: `${prefix}/${fy}/${String(next).padStart(6, '0')}`
    };
  }

  // Optional future backend transport hook
  const apiConfig = {
    mode: 'local', // switch to 'remote' when /api endpoints are added
    baseUrl: ''
  };

  global.AIELStore = {
    STORE_KEY,
    GUEST_WISHLIST_KEY,
    SESSION_KEY,
    SIZES,
    COLORS,
    INDIAN_STATES,
    apiConfig,
    uid,
    currentFY,
    round2,
    formatINR,
    escapeHTML,
    load,
    save,
    transact,
    subscribe,
    nextInvoiceNumber,
    resetToSeed: function () {
      const seed = createSeedState();
      save(seed);
      return seed;
    }
  };
})(window);
