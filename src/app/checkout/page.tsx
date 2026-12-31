'use client';

import React, { useEffect, useState, useRef } from 'react';
import Script from 'next/script';
import {
  ShieldCheck,
  Lock,
  Truck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  CreditCard,
} from 'lucide-react';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

interface BagItem {
  tier: number;
  productId?: string;
  qty: number;
  size: string;
  color: string;
  fit: string;
  position: string;
  text?: string;
  art?: { name: string; src: string } | null;
  logo?: { name: string; src: string } | null;
}

const PACKAGE_META = [
  { id: 'essential', name: 'Essential', cost: 499, printSize: 'A5', fabric: '160–180 GSM Cotton' },
  { id: 'signature', name: 'Signature', cost: 699, printSize: 'A4', fabric: '180–200 GSM Cotton' },
  { id: 'elite', name: 'Elite', cost: 999, printSize: 'A3 + chest logo', fabric: '220–240 GSM Acid Wash' },
];

export default function CheckoutPage() {
  const [items, setItems] = useState<BagItem[]>([]);
  const [customer, setCustomer] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    city: 'Puducherry',
    state: 'Puducherry',
    stateCode: '34',
    pincode: '605001',
    gstin: '',
  });
  const [fulfillmentMode, setFulfillmentMode] = useState<'pickup' | 'local_delivery' | 'courier'>('courier');
  const [shippingMethod, setShippingMethod] = useState<'standard' | 'express'>('standard');
  const [paymentChoice, setPaymentChoice] = useState<'razorpay_full' | 'razorpay_advance' | 'razorpay_me' | 'cod' | 'cash_pickup'>('razorpay_full');
  const [couponCode, setCouponCode] = useState('');
  const [existingOrderId, setExistingOrderId] = useState<string | null>(null);
  const [balanceOrder, setBalanceOrder] = useState<Record<string, unknown> | null>(null);

  const [sdkLoaded, setSdkLoaded] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const submitLock = useRef(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const payOrder = sp.get('orderId');
    if (payOrder) {
      setExistingOrderId(payOrder);
      fetch(`/api/razorpay/payment-status?orderId=${encodeURIComponent(payOrder)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.order) setBalanceOrder(d.order);
        })
        .catch(() => {});
    }

    fetch('/api/auth/session', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.authenticated && d.profile) {
          const defAddr = Array.isArray(d.addresses) && d.addresses.length ? d.addresses[0] : null;
          setCustomer((prev) => ({
            ...prev,
            name: prev.name || d.profile.full_name || '',
            email: prev.email || d.profile.email || '',
            phone: prev.phone || d.profile.phone || defAddr?.phone || '',
            address: prev.address || (defAddr ? [defAddr.line1, defAddr.line2].filter(Boolean).join(', ') : ''),
            city: defAddr?.city || prev.city,
            state: defAddr?.state || prev.state,
            stateCode: defAddr?.state_code || prev.stateCode,
            pincode: defAddr?.pincode || prev.pincode,
            gstin: prev.gstin || d.profile.gstin || '',
          }));
        }
      })
      .catch(() => {});

    try {
      const raw = localStorage.getItem('aiel-bag-v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const subtotal = balanceOrder
    ? Number(balanceOrder.total_amount || 0)
    : items.reduce((sum, it) => {
        const meta = PACKAGE_META[it.tier] || PACKAGE_META[0];
        return sum + meta.cost * Number(it.qty || 1);
      }, 0);

  const estGst = balanceOrder ? 0 : Math.round(subtotal * 0.05 * 100) / 100;
  const estShipping =
    balanceOrder || fulfillmentMode === 'pickup'
      ? 0
      : shippingMethod === 'express'
        ? 98
        : subtotal >= 1499
          ? 0
          : 49;

  const estGrandTotal = balanceOrder
    ? Math.max(0, Number(balanceOrder.total_amount || 0) - Number(balanceOrder.paid_amount || 0))
    : Math.round((subtotal + estGst + estShipping) * 100) / 100;

  const payableEstimate =
    paymentChoice === 'razorpay_advance' && !balanceOrder
      ? Math.round(estGrandTotal * 0.5 * 100) / 100
      : paymentChoice === 'cod' || paymentChoice === 'cash_pickup'
        ? 0
        : estGrandTotal;

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (submitLock.current || processing) return;
    submitLock.current = true;
    setProcessing(true);
    setError('');
    setStatusMessage('Validating order & creating secure payment...');

    try {
      const res = await fetch('/api/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          existingOrderId
            ? { existingOrderId }
            : {
                customer,
                fulfillmentMode,
                shippingMethod,
                paymentChoice,
                couponCode,
                items: items.map((it) => ({
                  tier: it.tier,
                  productId: it.productId || PACKAGE_META[it.tier]?.id || 'essential',
                  qty: it.qty,
                  size: it.size,
                  color: it.color,
                  fit: it.fit,
                  position: it.position,
                  text: it.text || '',
                })),
              }
        ),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not initialize order.');
      }

      if (data.razorpayMeUrl) {
        localStorage.removeItem('aiel-bag-v1');
        window.open(data.razorpayMeUrl, '_blank', 'noopener,noreferrer');
        window.location.href = `/payment/pending?orderId=${encodeURIComponent(data.orderId)}&method=razorpay_me`;
        return;
      }

      if (data.offlineConfirmed) {
        localStorage.removeItem('aiel-bag-v1');
        window.location.href = `/payment/success?orderId=${encodeURIComponent(data.orderId)}&offline=1`;
        return;
      }

      if (!window.Razorpay) {
        throw new Error('Razorpay Checkout script is still loading. Please try again in a second.');
      }

      setStatusMessage('Opening Razorpay Secure Checkout...');

      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.amountPaise,
        currency: 'INR',
        name: 'AIEL Design & Printing Studio',
        description: `Order ${data.orderNumber} (${data.paymentType})`,
        order_id: data.razorpayOrderId,
        prefill: {
          name: customer.name,
          email: customer.email,
          contact: customer.phone,
        },
        notes: {
          order_number: data.orderNumber,
          aiel_order_id: data.orderId,
        },
        theme: { color: '#101127' },
        modal: {
          ondismiss: () => {
            setProcessing(false);
            submitLock.current = false;
            window.location.href = `/payment/cancelled?orderId=${encodeURIComponent(data.orderId)}`;
          },
        },
        handler: async (response: Record<string, string>) => {
          setStatusMessage('Verifying payment signature with server...');
          try {
            const verRes = await fetch('/api/razorpay/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: data.orderId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verData = await verRes.json();
            if (verRes.status === 202) {
              window.location.href = `/payment/pending?orderId=${encodeURIComponent(data.orderId)}`;
              return;
            }
            if (!verRes.ok || !verData.verified) {
              window.location.href = `/payment/failed?orderId=${encodeURIComponent(data.orderId)}&reason=${encodeURIComponent(verData.error || 'Verification failed')}`;
              return;
            }
            localStorage.removeItem('aiel-bag-v1');
            window.location.href = `/payment/success?orderId=${encodeURIComponent(data.orderId)}&tx=${encodeURIComponent(verData.transactionRef)}`;
          } catch {
            window.location.href = `/payment/pending?orderId=${encodeURIComponent(data.orderId)}`;
          }
        },
      });

      rzp.on('payment.failed', (resp: Record<string, unknown>) => {
        const errObj = (resp.error || {}) as Record<string, string>;
        setProcessing(false);
        submitLock.current = false;
        window.location.href = `/payment/failed?orderId=${encodeURIComponent(data.orderId)}&reason=${encodeURIComponent(errObj.description || 'Payment failed')}`;
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout error.');
      setStatusMessage('');
      setProcessing(false);
      submitLock.current = false;
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F6F9] text-[#101127]">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" onLoad={() => setSdkLoaded(true)} />

      <header className="bg-[#101127] text-white py-4 px-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-[#D6FF3C] text-[#101127] font-black flex items-center justify-center text-sm">A</span>
            <div>
              <div className="font-bold text-sm">AIEL Design &amp; Printing Studio</div>
              <div className="text-[11px] text-[#D9CDFC]">Secure Checkout · Puducherry</div>
            </div>
          </div>
          <a href="/" className="text-xs text-[#D9CDFC] hover:text-white flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Storefront
          </a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 md:p-8">
        {!existingOrderId && items.length === 0 ? (
          <div className="bg-white rounded-2xl border p-8 text-center space-y-4">
            <h1 className="text-xl font-bold">Your shopping bag is empty</h1>
            <p className="text-sm text-slate-500">Add a custom T-shirt from the storefront before checking out.</p>
            <a href="/#shop" className="inline-block px-5 py-2.5 rounded-full bg-[#D6FF3C] text-[#101127] font-bold text-sm">
              Browse T-shirt Packages
            </a>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-5">
              {/* Step 1: Customer Info */}
              {!existingOrderId && (
                <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <h2 className="font-bold text-base">1. Customer Information</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Full Name *</label>
                      <input required value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Mobile Number *</label>
                      <input required maxLength={10} inputMode="numeric" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value.replace(/\D/g, '') })} placeholder="10-digit mobile" className="w-full px-3 py-2 rounded-xl border" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Email Address</label>
                      <input type="email" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} placeholder="you@example.com" className="w-full px-3 py-2 rounded-xl border" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1">Delivery Address</label>
                      <input required={fulfillmentMode !== 'pickup'} value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} placeholder="Door No, Street, Landmark" className="w-full px-3 py-2 rounded-xl border" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">City</label>
                      <input required={fulfillmentMode !== 'pickup'} value={customer.city} onChange={(e) => setCustomer({ ...customer, city: e.target.value })} className="w-full px-3 py-2 rounded-xl border" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">State &amp; PIN Code</label>
                      <div className="flex gap-2">
                        <input value={customer.state} onChange={(e) => setCustomer({ ...customer, state: e.target.value })} className="w-1/2 px-3 py-2 rounded-xl border" />
                        <input required={fulfillmentMode !== 'pickup'} maxLength={6} inputMode="numeric" value={customer.pincode} onChange={(e) => setCustomer({ ...customer, pincode: e.target.value.replace(/\D/g, '') })} placeholder="PIN" className="w-1/2 px-3 py-2 rounded-xl border" />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Step 2: Delivery Options */}
              {!existingOrderId && (
                <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4" />
                    <h2 className="font-bold text-base">2. Delivery Options</h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    {[
                      ['pickup', 'Store Pickup (Puducherry)', 'Free'],
                      ['local_delivery', 'Local Delivery', subtotal >= 1499 ? 'Free' : '₹49'],
                      ['courier', 'Courier Shipping', shippingMethod === 'express' ? '₹98 Express' : subtotal >= 1499 ? 'Free' : '₹49'],
                    ].map(([val, title, tag]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setFulfillmentMode(val as typeof fulfillmentMode)}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          fulfillmentMode === val ? 'border-[#101127] bg-[#F2EFFF] font-bold' : 'bg-white'
                        }`}
                      >
                        <div>{title}</div>
                        <div className="text-slate-500 mt-0.5">{tag}</div>
                      </button>
                    ))}
                  </div>
                  {fulfillmentMode === 'courier' && (
                    <div className="flex gap-3 text-xs pt-1">
                      <label className="flex items-center gap-1.5 font-semibold">
                        <input type="radio" checked={shippingMethod === 'standard'} onChange={() => setShippingMethod('standard')} /> Standard
                      </label>
                      <label className="flex items-center gap-1.5 font-semibold">
                        <input type="radio" checked={shippingMethod === 'express'} onChange={() => setShippingMethod('express')} /> Express
                      </label>
                    </div>
                  )}
                </section>
              )}

              {/* Step 4: Payment Option */}
              <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    <h2 className="font-bold text-base">4. Payment Method</h2>
                  </div>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#D9CDFC] font-bold">Razorpay Secured</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {!existingOrderId ? (
                    <>
                      <label className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2 ${paymentChoice === 'razorpay_full' ? 'bg-[#F2EFFF] border-[#101127]' : ''}`}>
                        <input type="radio" name="payChoice" checked={paymentChoice === 'razorpay_full'} onChange={() => setPaymentChoice('razorpay_full')} />
                        <div><strong>Pay Full Online (100%)</strong><div className="text-slate-500">UPI, GPay, PhonePe, Cards, Netbanking</div></div>
                      </label>
                      <label className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2 ${paymentChoice === 'razorpay_advance' ? 'bg-[#F2EFFF] border-[#101127]' : ''}`}>
                        <input type="radio" name="payChoice" checked={paymentChoice === 'razorpay_advance'} onChange={() => setPaymentChoice('razorpay_advance')} />
                        <div><strong>Pay 50% Advance Online</strong><div className="text-slate-500">Pay balance before delivery</div></div>
                      </label>
                      <label className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2 sm:col-span-2 ${paymentChoice === 'razorpay_me' ? 'bg-[#F2EFFF] border-[#101127]' : ''}`}>
                        <input type="radio" name="payChoice" checked={paymentChoice === 'razorpay_me'} onChange={() => setPaymentChoice('razorpay_me')} />
                        <div>
                          <strong>Razorpay.me Quick Pay (@aielenterprises)</strong>
                          <div className="text-slate-500">Opens https://razorpay.me/@aielenterprises to pay directly via UPI, Cards, Netbanking or Wallets</div>
                        </div>
                      </label>
                      <label className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2 ${paymentChoice === 'cod' ? 'bg-[#F2EFFF] border-[#101127]' : ''}`}>
                        <input type="radio" name="payChoice" checked={paymentChoice === 'cod'} onChange={() => setPaymentChoice('cod')} />
                        <div><strong>Cash on Delivery</strong><div className="text-slate-500">Pay cash when delivered</div></div>
                      </label>
                      <label className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2 ${paymentChoice === 'cash_pickup' ? 'bg-[#F2EFFF] border-[#101127]' : ''}`}>
                        <input type="radio" name="payChoice" checked={paymentChoice === 'cash_pickup'} onChange={() => setPaymentChoice('cash_pickup')} />
                        <div><strong>Cash on Store Pickup</strong><div className="text-slate-500">Pay at Puducherry studio</div></div>
                      </label>
                    </>
                  ) : (
                    <div className="sm:col-span-2 p-3 rounded-xl border bg-[#F2EFFF] font-semibold">
                      Remaining Balance Payment for Order {String(balanceOrder?.order_number || existingOrderId)}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Step 3: Order Summary */}
            <aside className="lg:col-span-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 sticky top-6">
                <h2 className="font-bold text-base">3. Order Summary</h2>
                {!existingOrderId ? (
                  <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                    {items.map((it, idx) => {
                      const meta = PACKAGE_META[it.tier] || PACKAGE_META[0];
                      return (
                        <div key={idx} className="flex gap-3 pb-3 border-b border-slate-100 text-xs">
                          <img src={it.art?.src || '/assets/collection.webp'} alt={meta.name} className="w-14 h-14 rounded-lg object-cover border shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="font-bold">{meta.name} × {it.qty}</div>
                            <div className="text-slate-500">{it.color} · {it.size} · {it.fit}</div>
                            <div className="text-slate-500">{meta.fabric} · {meta.printSize} ({it.position})</div>
                            {it.text && <div className="text-slate-700 italic">“{it.text}”</div>}
                          </div>
                          <div className="font-bold">₹{meta.cost * it.qty}</div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs space-y-1 p-3 rounded-xl bg-[#F6F6F9]">
                    <div><strong>Order:</strong> {String(balanceOrder?.order_number || '')}</div>
                    <div><strong>Total Order Value:</strong> ₹{Number(balanceOrder?.total_amount || 0)}</div>
                    <div><strong>Advance Already Paid:</strong> ₹{Number(balanceOrder?.paid_amount || 0)}</div>
                  </div>
                )}

                {!existingOrderId && (
                  <div className="flex gap-2">
                    <input value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} placeholder="Promo coupon (optional)" className="flex-1 px-3 py-2 rounded-xl border text-xs" />
                  </div>
                )}

                <div className="space-y-1.5 text-xs pt-2 border-t">
                  {!existingOrderId && (
                    <>
                      <div className="flex justify-between"><span>Subtotal</span><span>₹{subtotal}</span></div>
                      <div className="flex justify-between"><span>Est. GST (5%)</span><span>₹{estGst}</span></div>
                      <div className="flex justify-between"><span>Delivery</span><span>{estShipping === 0 ? 'FREE' : `₹${estShipping}`}</span></div>
                    </>
                  )}
                  <div className="flex justify-between text-base font-bold pt-2 border-t">
                    <span>{paymentChoice === 'razorpay_advance' ? 'Payable Now (Advance)' : 'Final Payable'}</span>
                    <span>₹{payableEstimate}</span>
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}
                {statusMessage && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-[#F2EFFF] text-[#101127] text-xs font-medium">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>{statusMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={processing || (!sdkLoaded && (paymentChoice === 'razorpay_full' || paymentChoice === 'razorpay_advance'))}
                  className="w-full py-3.5 px-5 rounded-full bg-[#D6FF3C] text-[#101127] font-bold text-sm hover:brightness-95 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  <span>
                    {paymentChoice === 'cod' || paymentChoice === 'cash_pickup'
                      ? 'Confirm Order'
                      : paymentChoice === 'razorpay_me'
                        ? `Pay ₹${payableEstimate} via Razorpay.me`
                        : `Pay Securely ₹${payableEstimate}`}
                  </span>
                </button>

                <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>256-bit SSL · Official Razorpay Standard Checkout</span>
                </div>
              </div>
            </aside>
          </form>
        )}
      </main>
    </div>
  );
}
