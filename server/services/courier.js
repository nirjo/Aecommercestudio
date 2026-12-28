'use strict';
const crypto = require('crypto');

class MockCourierAdapter {
  constructor() {
    this.name = 'mock';
  }

  async checkPincodeRemote() {
    return null;
  }

  async createShipment({ order }) {
    const awbNumber = `AIEL${Date.now().toString().slice(-6)}${String(order.id).padStart(4, '0')}`;
    const now = new Date().toISOString();
    return {
      provider: 'mock',
      awbNumber,
      status: 'manifested',
      trackingUrl: `/orders?awb=${encodeURIComponent(awbNumber)}`,
      event: {
        status: 'manifested',
        location: 'Puducherry Hub',
        message: 'Shipment created and AWB assigned.',
        timestamp: now
      }
    };
  }
}

class ShiprocketAdapter {
  constructor() {
    this.name = 'shiprocket';
    this.token = process.env.SHIPROCKET_TOKEN || '';
    this.baseUrl = 'https://apiv2.shiprocket.in/v1/external';
  }

  async checkPincodeRemote(pincode) {
    if (!this.token) return null;
    try {
      const res = await fetch(`${this.baseUrl}/courier/serviceability/?pickup_postcode=605001&delivery_postcode=${encodeURIComponent(pincode)}&cod=1&weight=0.5`, {
        headers: { Authorization: `Bearer ${this.token}` }
      });
      if (!res.ok) return null;
      const data = await res.json();
      const couriers = data?.data?.available_courier_companies || [];
      if (!couriers.length) return { serviceable: false, codAvailable: false };
      const best = couriers[0];
      return {
        serviceable: true,
        codAvailable: couriers.some(c => Number(c.cod) === 1),
        estimatedDaysStandard: Number(best.estimated_delivery_days || 5),
        estimatedDaysExpress: Math.max(1, Number(best.estimated_delivery_days || 4) - 2)
      };
    } catch {
      return null;
    }
  }

  async createShipment({ order, items, address }) {
    if (!this.token) {
      throw Object.assign(new Error('SHIPROCKET_TOKEN is not configured.'), { status: 500 });
    }
    const payload = {
      order_id: order.order_number,
      order_date: new Date(order.created_at).toISOString().slice(0, 16).replace('T', ' '),
      billing_customer_name: order.customer_name,
      billing_last_name: '',
      billing_address: address.line1 || 'Pickup',
      billing_city: address.city || 'Puducherry',
      billing_pincode: address.pincode || '605001',
      billing_state: address.state || 'Puducherry',
      billing_country: 'India',
      billing_email: order.customer_email || 'orders@aielstudio.in',
      billing_phone: order.customer_phone,
      shipping_is_billing: true,
      order_items: items.map(it => ({
        name: `${it.product_name} (${it.size}/${it.color})`,
        sku: `AIEL-${it.id}`,
        units: it.qty,
        selling_price: Number(it.unit_price_inr)
      })),
      payment_method: order.payment_method === 'cod' ? 'COD' : 'Prepaid',
      sub_total: Number(order.total_inr),
      length: 30, breadth: 25, height: 5, weight: 0.4
    };
    const res = await fetch(`${this.baseUrl}/orders/create/adhoc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      throw Object.assign(new Error(data?.message || 'Shiprocket shipment creation failed.'), { status: 502 });
    }
    const awb = data.awb_code || `SR-${data.shipment_id || order.id}`;
    return {
      provider: 'shiprocket',
      awbNumber: String(awb),
      status: 'manifested',
      trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`,
      event: {
        status: 'manifested',
        location: 'Puducherry Origin',
        message: `Created in Shiprocket (Order ID: ${data.order_id || order.order_number})`,
        timestamp: new Date().toISOString()
      }
    };
  }
}

class DelhiveryAdapter {
  constructor() {
    this.name = 'delhivery';
    this.token = process.env.DELHIVERY_API_TOKEN || '';
    this.baseUrl = process.env.DELHIVERY_BASE_URL || 'https://track.delhivery.com';
  }

  async checkPincodeRemote(pincode) {
    if (!this.token) return null;
    try {
      const res = await fetch(`${this.baseUrl}/c/api/pin-codes/json/?filter_codes=${encodeURIComponent(pincode)}`, {
        headers: { Authorization: `Token ${this.token}` }
      });
      if (!res.ok) return null;
      const data = await res.json();
      const rec = data?.delivery_codes?.[0]?.postal_code;
      if (!rec) return { serviceable: false, codAvailable: false };
      return {
        serviceable: rec.pre_paid === 'Y' || rec.cod === 'Y',
        codAvailable: rec.cod === 'Y',
        city: rec.city || '',
        state: rec.state_code || ''
      };
    } catch {
      return null;
    }
  }

  async createShipment({ order, address }) {
    if (!this.token) {
      throw Object.assign(new Error('DELHIVERY_API_TOKEN is not configured.'), { status: 500 });
    }
    const body = 'format=json&data=' + encodeURIComponent(JSON.stringify({
      shipments: [{
        name: order.customer_name,
        add: `${address.line1 || ''} ${address.line2 || ''}`.trim(),
        pin: address.pincode,
        city: address.city,
        state: address.state,
        country: 'India',
        phone: order.customer_phone,
        order: order.order_number,
        payment_mode: order.payment_method === 'cod' ? 'COD' : 'Prepaid',
        total_amount: Number(order.total_inr)
      }],
      pickup_location: { name: process.env.DELHIVERY_PICKUP_NAME || 'AIEL Studio Puducherry' }
    }));
    const res = await fetch(`${this.baseUrl}/api/cmu/create.json`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${this.token}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    });
    const data = await res.json();
    const pkg = data?.packages?.[0];
    if (!res.ok || !pkg?.waybill) {
      throw Object.assign(new Error(data?.rmk || 'Delhivery shipment creation failed.'), { status: 502 });
    }
    return {
      provider: 'delhivery',
      awbNumber: String(pkg.waybill),
      status: 'manifested',
      trackingUrl: `https://www.delhivery.com/track/package/${encodeURIComponent(pkg.waybill)}`,
      event: {
        status: 'manifested',
        location: 'Puducherry Origin',
        message: 'Created in Delhivery.',
        timestamp: new Date().toISOString()
      }
    };
  }
}

function getCourierAdapter(providerOverride = null) {
  const provider = (providerOverride || process.env.COURIER_PROVIDER || 'mock').toLowerCase();
  if (provider === 'shiprocket') return new ShiprocketAdapter();
  if (provider === 'delhivery') return new DelhiveryAdapter();
  return new MockCourierAdapter();
}

function verifyWebhookSecret(req, rawBody) {
  const secret = process.env.COURIER_WEBHOOK_SECRET;
  if (!secret) return true;
  const headerSecret = req.headers['x-webhook-secret'] || '';
  if (headerSecret && headerSecret === secret) return true;
  const sig = req.headers['x-courier-signature'] || '';
  if (sig) {
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    if (sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

module.exports = { getCourierAdapter, verifyWebhookSecret };
