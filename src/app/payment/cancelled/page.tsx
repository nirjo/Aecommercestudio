'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowRight, ShoppingBag } from 'lucide-react';

function CancelledContent() {
  const sp = useSearchParams();
  const orderId = sp.get('orderId') || '';

  return (
    <div className="min-h-screen bg-[#F6F6F9] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-lg p-6 md:p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-9 h-9" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-[#101127]">Payment Cancelled</h1>
          <p className="text-sm text-slate-600 mt-1.5">
            You closed the payment window before completing checkout. Your bag items have been preserved.
          </p>
        </div>
        <div className="space-y-2.5 text-xs">
          <a href={orderId ? `/checkout?orderId=${encodeURIComponent(orderId)}` : '/checkout'} className="w-full py-3 px-4 rounded-full bg-[#D6FF3C] text-[#101127] font-bold flex items-center justify-center gap-2">
            Resume Checkout <ArrowRight className="w-4 h-4" />
          </a>
          <a href="/#shop" className="w-full py-2.5 px-4 rounded-full border border-slate-300 font-semibold flex items-center justify-center gap-2">
            <ShoppingBag className="w-4 h-4" /> Return to Storefront
          </a>
        </div>
      </div>
    </div>
  );
}

export default function PaymentCancelledPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F6F9]" />}>
      <CancelledContent />
    </Suspense>
  );
}
