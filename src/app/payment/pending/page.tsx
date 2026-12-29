'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2, RefreshCw } from 'lucide-react';

function PendingContent() {
  const sp = useSearchParams();
  const orderId = sp.get('orderId') || '';
  const [checking, setChecking] = useState(false);
  const [statusText, setStatusText] = useState('Verifying payment status with Razorpay...');

  async function checkStatus() {
    if (!orderId || checking) return;
    setChecking(true);
    try {
      const res = await fetch(`/api/razorpay/payment-status?orderId=${encodeURIComponent(orderId)}`);
      if (res.ok) {
        const d = await res.json();
        if (d.order?.payment_status === 'paid' || d.order?.payment_status === 'partial') {
          localStorage.removeItem('aiel-bag-v1');
          window.location.href = `/payment/success?orderId=${encodeURIComponent(orderId)}`;
          return;
        }
        if (d.latestAttempt?.status === 'failed') {
          window.location.href = `/payment/failed?orderId=${encodeURIComponent(orderId)}&reason=${encodeURIComponent(d.latestAttempt.error_description || 'Payment failed')}`;
          return;
        }
        setStatusText('Payment is still awaiting confirmation from your bank/UPI app.');
      }
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    checkStatus();
    const timer = setInterval(checkStatus, 6000);
    return () => clearInterval(timer);
  }, [orderId]);

  return (
    <div className="min-h-screen bg-[#F6F6F9] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-lg p-6 md:p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-[#F2EFFF] text-[#101127] flex items-center justify-center mx-auto">
          <Loader2 className="w-9 h-9 animate-spin" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-[#101127]">Payment Processing</h1>
          <p className="text-sm text-slate-600 mt-1.5">{statusText}</p>
          <p className="text-xs text-slate-400 mt-2">Do not press Back or pay again — we automatically check for webhook &amp; bank confirmation.</p>
        </div>
        <button
          type="button"
          onClick={checkStatus}
          disabled={checking}
          className="w-full py-3 px-4 rounded-full bg-[#101127] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking Status...' : 'Refresh Payment Status'}
        </button>
      </div>
    </div>
  );
}

export default function PaymentPendingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F6F9]" />}>
      <PendingContent />
    </Suspense>
  );
}
