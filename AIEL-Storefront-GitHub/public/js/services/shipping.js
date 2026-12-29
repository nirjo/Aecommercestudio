(function (global) {
  'use strict';

  const Store = global.AIELStore;
  const Courier = global.AIELCourier;

  function addDaysFormatted(days) {
    const d = new Date();
    d.setDate(d.getDate() + Number(days || 1));
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' });
  }

  function checkPincode(pincode, weightGrams) {
    const res = Courier.checkServiceability(pincode, weightGrams || 250, true);
    return Object.assign({}, res, {
      standardEtaDate: addDaysFormatted(res.standardDays),
      expressEtaDate: addDaysFormatted(res.expressDays)
    });
  }

  function pickRule(db, method, zone, weightGrams) {
    const active = db.shippingRules.filter(function (r) {
      return r.active !== false &&
        r.method === method &&
        Number(weightGrams) >= Number(r.minWeightG || 0) &&
        Number(weightGrams) <= Number(r.maxWeightG || 999999);
    });
    const exactZone = active.find(function (r) { return r.zone === zone; });
    return exactZone || active.find(function (r) { return r.zone === 'all'; }) || active[0] || null;
  }

  function computeRuleCost(rule, weightGrams, overrideRate) {
    if (overrideRate != null) return Number(overrideRate);
    if (!rule) return 0;
    const extraUnits = Math.max(0, Math.ceil((Number(weightGrams) - 500) / 500));
    return Store.round2(Number(rule.baseRate || 0) + extraUnits * Number(rule.per500gRate || 0));
  }

  function calculateShippingOptions(params) {
    const subtotal = Number(params.subtotal || 0);
    const weightGrams = Math.max(100, Number(params.weightGrams || 250));
    const fulfillmentMode = params.fulfillmentMode || 'delivery';
    const hasFreeShippingCoupon = Boolean(params.freeShippingCoupon);
    const db = Store.load();
    const freeThreshold = Number(db.settings.freeShippingThreshold || 1499);

    if (fulfillmentMode === 'pickup') {
      return {
        serviceable: true,
        codAvailable: true,
        pincodeInfo: null,
        options: [
          {
            method: 'pickup',
            name: 'Pickup in Puducherry',
            rate: 0,
            etaLabel: 'Confirmed on studio quote',
            freeReason: 'Studio pickup'
          }
        ]
      };
    }

    const pinInfo = params.pincode && /^[1-9]\d{5}$/.test(String(params.pincode))
      ? checkPincode(params.pincode, weightGrams)
      : { serviceable: true, codAvailable: true, zone: 'all', standardDays: 4, expressDays: 2, standardRateOverride: null, expressRateOverride: null };

    if (!pinInfo.serviceable) {
      return {
        serviceable: false,
        codAvailable: false,
        pincodeInfo: pinInfo,
        options: []
      };
    }

    const stdRule = pickRule(db, 'standard', pinInfo.zone, weightGrams);
    const expRule = pickRule(db, 'express', pinInfo.zone, weightGrams);
    const rawStdRate = computeRuleCost(stdRule, weightGrams, pinInfo.standardRateOverride);
    const rawExpRate = computeRuleCost(expRule, weightGrams, pinInfo.expressRateOverride);

    const thresholdMet = subtotal >= freeThreshold;
    const isFreeUnlocked = thresholdMet || hasFreeShippingCoupon;

    const options = [];
    if (isFreeUnlocked) {
      options.push({
        method: 'free',
        name: 'Free Shipping',
        rate: 0,
        etaLabel: `${addDaysFormatted(pinInfo.standardDays)} (${pinInfo.standardDays}d)`,
        freeReason: hasFreeShippingCoupon ? 'Coupon applied' : `Free above ${Store.formatINR(freeThreshold)}`
      });
    }
    options.push({
      method: 'standard',
      name: stdRule ? stdRule.name : 'Standard Delivery',
      rate: isFreeUnlocked ? 0 : rawStdRate,
      baseRate: rawStdRate,
      etaLabel: `${addDaysFormatted(pinInfo.standardDays)} (${pinInfo.standardDays}d)`,
      freeReason: isFreeUnlocked ? (hasFreeShippingCoupon ? 'Free via coupon' : `Free above ${Store.formatINR(freeThreshold)}`) : ''
    });
    options.push({
      method: 'express',
      name: expRule ? expRule.name : 'Express Delivery',
      rate: rawExpRate,
      baseRate: rawExpRate,
      etaLabel: `${addDaysFormatted(pinInfo.expressDays)} (${pinInfo.expressDays}d)`,
      freeReason: ''
    });

    return {
      serviceable: true,
      codAvailable: pinInfo.codAvailable,
      pincodeInfo: pinInfo,
      freeThreshold: freeThreshold,
      options: options
    };
  }

  function listPincodes() {
    return Store.load().pincodes;
  }

  function savePincode(input) {
    const pin = String(input.pincode || '').trim();
    if (!/^[1-9]\d{5}$/.test(pin)) throw new Error('PIN code must be 6 digits.');
    const statePair = Store.INDIAN_STATES.find(function (s) { return s[0] === String(input.stateCode); });
    return Store.transact(function (db) {
      const existing = db.pincodes.find(function (p) { return p.pincode === pin; });
      const row = {
        pincode: pin,
        city: String(input.city || '').trim() || 'City',
        state: statePair ? statePair[1] : String(input.state || 'Puducherry'),
        stateCode: statePair ? statePair[0] : String(input.stateCode || '34'),
        zone: ['local', 'regional', 'metro', 'national', 'remote'].includes(input.zone) ? input.zone : 'national',
        serviceable: input.serviceable !== false,
        codAvailable: input.codAvailable !== false,
        standardDays: Math.max(1, Number(input.standardDays || 4)),
        expressDays: Math.max(1, Number(input.expressDays || 2)),
        standardRateOverride: input.standardRateOverride === '' || input.standardRateOverride == null ? null : Number(input.standardRateOverride),
        expressRateOverride: input.expressRateOverride === '' || input.expressRateOverride == null ? null : Number(input.expressRateOverride)
      };
      if (existing) Object.assign(existing, row);
      else db.pincodes.push(row);
      return row;
    });
  }

  function deletePincode(pincode) {
    Store.transact(function (db) {
      db.pincodes = db.pincodes.filter(function (p) { return p.pincode !== pincode; });
    });
  }

  function listShippingRules() {
    return Store.load().shippingRules;
  }

  function saveShippingRule(input) {
    return Store.transact(function (db) {
      const id = input.id || Store.uid('rule');
      const existing = db.shippingRules.find(function (r) { return r.id === id; });
      const row = {
        id: id,
        method: ['standard', 'express', 'free'].includes(input.method) ? input.method : 'standard',
        name: String(input.name || 'Standard Delivery').trim(),
        zone: String(input.zone || 'all').trim(),
        minWeightG: Math.max(0, Number(input.minWeightG || 0)),
        maxWeightG: Math.max(0, Number(input.maxWeightG || 50000)),
        baseRate: Math.max(0, Number(input.baseRate || 0)),
        per500gRate: Math.max(0, Number(input.per500gRate || 0)),
        freeAboveSubtotal: input.freeAboveSubtotal === '' || input.freeAboveSubtotal == null ? null : Number(input.freeAboveSubtotal),
        etaMinDays: Math.max(1, Number(input.etaMinDays || 2)),
        etaMaxDays: Math.max(1, Number(input.etaMaxDays || 5)),
        active: input.active !== false
      };
      if (existing) Object.assign(existing, row);
      else db.shippingRules.push(row);
      return row;
    });
  }

  function deleteShippingRule(ruleId) {
    Store.transact(function (db) {
      db.shippingRules = db.shippingRules.filter(function (r) { return r.id !== ruleId; });
    });
  }

  global.AIELShipping = {
    checkPincode,
    calculateShippingOptions,
    listPincodes,
    savePincode,
    deletePincode,
    listShippingRules,
    saveShippingRule,
    deleteShippingRule
  };
})(window);
