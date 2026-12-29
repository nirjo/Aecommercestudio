(function (global) {
  'use strict';

  const Store = global.AIELStore;

  const STATUS_LABELS = {
    created: 'Shipment created & label generated',
    manifested: 'Manifested for dispatch',
    picked_up: 'Picked up by courier partner',
    in_transit: 'In transit to destination hub',
    out_for_delivery: 'Out for delivery',
    delivered: 'Delivered to customer',
    rto: 'Return to origin initiated',
    cancelled: 'Shipment cancelled'
  };

  // Pluggable courier adapters configured via settings/env keys when backend is attached.
  const adapters = {
    shiprocket: {
      name: 'Shiprocket',
      envKeys: ['SHIPROCKET_EMAIL', 'SHIPROCKET_PASSWORD', 'SHIPROCKET_PICKUP_PINCODE'],
      buildTrackingUrl: function (awb) {
        return 'https://shiprocket.co/tracking/' + encodeURIComponent(awb);
      },
      generateAwb: function () {
        return 'SRPY' + Date.now().toString().slice(-8);
      }
    },
    delhivery: {
      name: 'Delhivery',
      envKeys: ['DELHIVERY_API_TOKEN', 'DELHIVERY_CLIENT_NAME'],
      buildTrackingUrl: function (awb) {
        return 'https://www.delhivery.com/track/package/' + encodeURIComponent(awb);
      },
      generateAwb: function () {
        return 'DLV' + Date.now().toString().slice(-9);
      }
    }
  };

  function getProvider(providerKey) {
    const db = Store.load();
    const key = (providerKey || db.settings.courierProvider || 'shiprocket').toLowerCase();
    return adapters[key] || adapters.shiprocket;
  }

  function inferFallbackZone(pincode) {
    const pin = String(pincode || '');
    if (pin.startsWith('605')) {
      return { city: 'Puducherry Region', state: 'Puducherry', stateCode: '34', zone: 'local', serviceable: true, codAvailable: true, standardDays: 2, expressDays: 1 };
    }
    if (/^6[0-4]/.test(pin)) {
      return { city: 'Tamil Nadu', state: 'Tamil Nadu', stateCode: '33', zone: 'regional', serviceable: true, codAvailable: true, standardDays: 3, expressDays: 2 };
    }
    if (/^[14567]/.test(pin)) {
      return { city: 'Serviceable City', state: 'Karnataka', stateCode: '29', zone: 'metro', serviceable: true, codAvailable: true, standardDays: 5, expressDays: 2 };
    }
    if (/^79/.test(pin)) {
      return { city: 'North-East Region', state: 'Manipur', stateCode: '14', zone: 'remote', serviceable: true, codAvailable: false, standardDays: 7, expressDays: 4 };
    }
    return { city: 'Serviceable PIN', state: 'Maharashtra', stateCode: '27', zone: 'national', serviceable: true, codAvailable: true, standardDays: 5, expressDays: 3 };
  }

  function checkServiceability(pincode, weightGrams, codRequested) {
    const pin = String(pincode || '').trim();
    if (!/^[1-9]\d{5}$/.test(pin)) {
      throw new Error('Enter a valid 6-digit Indian PIN code.');
    }
    const db = Store.load();
    const row = db.pincodes.find(function (p) { return p.pincode === pin; });
    const resolved = row || Object.assign({ pincode: pin }, inferFallbackZone(pin), { source: 'courier_adapter' });
    return {
      pincode: pin,
      city: resolved.city,
      state: resolved.state,
      stateCode: resolved.stateCode,
      zone: resolved.zone,
      serviceable: Boolean(resolved.serviceable),
      codAvailable: Boolean(resolved.serviceable && resolved.codAvailable && (!codRequested || true)),
      standardDays: Number(resolved.standardDays || 4),
      expressDays: Number(resolved.expressDays || 2),
      standardRateOverride: resolved.standardRateOverride != null ? Number(resolved.standardRateOverride) : null,
      expressRateOverride: resolved.expressRateOverride != null ? Number(resolved.expressRateOverride) : null,
      provider: getProvider().name,
      weightGrams: Number(weightGrams || 250)
    };
  }

  function createShipment(orderId, providerKey, customAwb) {
    return Store.transact(function (db) {
      const order = db.orders.find(function (o) { return o.id === orderId; });
      if (!order) throw new Error('Order not found.');
      if (order.status === 'cancelled') throw new Error('Cannot create a shipment for a cancelled order.');
      const existing = db.shipments.find(function (s) { return s.orderId === orderId; });
      if (existing) throw new Error('Shipment already exists (AWB: ' + existing.awbNumber + ').');

      const providerId = (providerKey || db.settings.courierProvider || 'shiprocket').toLowerCase();
      const adapter = getProvider(providerId);
      const awb = String(customAwb || '').trim() || adapter.generateAwb();
      const now = new Date().toISOString();

      const shipment = {
        id: Store.uid('shp'),
        orderId: order.id,
        courierProvider: providerId,
        awbNumber: awb,
        trackingUrl: adapter.buildTrackingUrl(awb),
        status: 'created',
        events: [
          {
            status: 'created',
            label: STATUS_LABELS.created,
            location: db.settings.sellerState || 'Puducherry',
            at: now
          }
        ],
        createdAt: now,
        updatedAt: now
      };
      db.shipments.push(shipment);
      if (order.status === 'placed' || order.status === 'packed') {
        order.status = 'shipped';
        order.updatedAt = now;
      }
      return shipment;
    });
  }

  function handleTrackingWebhook(payload) {
    // Supports real webhook payload shape: { awb_number, status, location, message, timestamp }
    const awb = String(payload.awbNumber || payload.awb_number || '').trim();
    const status = String(payload.status || '').trim().toLowerCase();
    if (!awb) throw new Error('AWB number is required.');
    if (!STATUS_LABELS[status]) throw new Error('Unsupported tracking status: ' + status);

    return Store.transact(function (db) {
      const shipment = db.shipments.find(function (s) { return s.awbNumber === awb; });
      if (!shipment) throw new Error('Shipment not found for AWB ' + awb);
      const now = payload.timestamp || new Date().toISOString();
      shipment.status = status;
      shipment.updatedAt = now;
      shipment.events.push({
        status: status,
        label: payload.message || STATUS_LABELS[status],
        location: payload.location || 'Transit Hub',
        at: now
      });

      const order = db.orders.find(function (o) { return o.id === shipment.orderId; });
      if (order) {
        if (status === 'delivered') {
          order.status = 'delivered';
          order.deliveredAt = now;
        } else if (status === 'picked_up' || status === 'in_transit' || status === 'out_for_delivery') {
          if (order.status !== 'delivered' && order.status !== 'cancelled') order.status = 'shipped';
        } else if (status === 'cancelled') {
          if (order.status !== 'delivered') order.status = 'cancelled';
        }
        order.updatedAt = now;
      }
      return shipment;
    });
  }

  global.AIELCourier = {
    adapters,
    STATUS_LABELS,
    getProvider,
    checkServiceability,
    createShipment,
    handleTrackingWebhook
  };
})(window);
