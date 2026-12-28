(function (global) {
  'use strict';

  const Store = global.AIELStore;

  function buildReports() {
    const db = Store.load();
    const activeOrders = db.orders.filter(function (o) { return o.status !== 'cancelled'; });

    const dailyMap = new Map();
    const monthlyMap = new Map();
    const prodMap = new Map();
    const taxSummary = { taxable: 0, cgst: 0, sgst: 0, igst: 0, totalTax: 0, revenue: 0 };

    activeOrders.forEach(function (o) {
      const dayKey = String(o.createdAt || '').slice(0, 10);
      const monthKey = String(o.createdAt || '').slice(0, 7);
      const orderTax = Store.round2(Number(o.cgstAmount || 0) + Number(o.sgstAmount || 0) + Number(o.igstAmount || 0));

      [
        [dailyMap, dayKey],
        [monthlyMap, monthKey]
      ].forEach(function (pair) {
        const map = pair[0];
        const key = pair[1];
        const cur = map.get(key) || { key: key, orders: 0, taxable: 0, tax: 0, revenue: 0 };
        cur.orders += 1;
        cur.taxable = Store.round2(cur.taxable + Number(o.taxableAmount || 0));
        cur.tax = Store.round2(cur.tax + orderTax);
        cur.revenue = Store.round2(cur.revenue + Number(o.totalAmount || 0));
        map.set(key, cur);
      });

      taxSummary.taxable = Store.round2(taxSummary.taxable + Number(o.taxableAmount || 0));
      taxSummary.cgst = Store.round2(taxSummary.cgst + Number(o.cgstAmount || 0));
      taxSummary.sgst = Store.round2(taxSummary.sgst + Number(o.sgstAmount || 0));
      taxSummary.igst = Store.round2(taxSummary.igst + Number(o.igstAmount || 0));
      taxSummary.totalTax = Store.round2(taxSummary.totalTax + orderTax);
      taxSummary.revenue = Store.round2(taxSummary.revenue + Number(o.totalAmount || 0));

      (o.items || []).forEach(function (it) {
        const cur = prodMap.get(it.productId) || { productId: it.productId, name: it.productName, units: 0, revenue: 0 };
        cur.units += Number(it.qty || 0);
        cur.revenue = Store.round2(cur.revenue + Number(it.lineTotal || 0));
        prodMap.set(it.productId, cur);
      });
    });

    const couponStats = db.coupons.map(function (c) {
      const usages = db.couponUsages.filter(function (u) { return u.couponId === c.id; });
      const discountTotal = usages.reduce(function (s, u) { return Store.round2(s + Number(u.discountAmount || 0)); }, 0);
      return {
        code: c.code,
        type: c.type,
        uses: usages.length,
        discountTotal: discountTotal,
        active: c.active
      };
    });

    const stockSummary = {
      totalSkus: db.variants.length,
      totalUnits: db.variants.reduce(function (s, v) { return s + Number(v.stockQty || 0); }, 0),
      outOfStock: db.variants.filter(function (v) { return Number(v.stockQty || 0) <= 0; }).length,
      lowStock: db.variants.filter(function (v) {
        const th = v.lowStockThreshold != null ? v.lowStockThreshold : db.settings.defaultLowStockThreshold;
        return Number(v.stockQty || 0) > 0 && Number(v.stockQty || 0) <= Number(th);
      }).length
    };

    return {
      totalOrders: activeOrders.length,
      cancelledOrders: db.orders.filter(function (o) { return o.status === 'cancelled'; }).length,
      dailySales: Array.from(dailyMap.values()).sort(function (a, b) { return b.key.localeCompare(a.key); }),
      monthlySales: Array.from(monthlyMap.values()).sort(function (a, b) { return b.key.localeCompare(a.key); }),
      topProducts: Array.from(prodMap.values()).sort(function (a, b) { return b.revenue - a.revenue; }),
      couponStats: couponStats,
      stockSummary: stockSummary,
      taxSummary: taxSummary
    };
  }

  global.AIELReports = {
    buildReports
  };
})(window);
