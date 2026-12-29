'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { XCircle, RotateCcw, ShoppingCart, MessageCircle } from 'lucide-react';

function FailedContent() {
  const sp = useSearchParams();
  const orderId = sp.get('orderId') || '';
  const reason = sp.get('reason') || 'The payment could not be completed or verified.';

  return (
    <div className="min-h-screen bg-[#F6F6F9] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-lg p-6 md:p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <XCircle className="w-10 h-10" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-[#101127]">Payment Failed</h1>
          <p className="text-sm text-slate-600 mt-1.5">{reason}</p>
          <p className="text-xs text-slate-400 mt-2">No amount has been captured. If any amount was debited, Razorpay auto-refunds within 5–7 business days.</p>
        </div>
        <div className="space-y-2.5 text-xs">
          <a href={orderId ? `/checkout?orderId=${encodeURIComponent(orderId)}` : '/checkout'} className="w-full py-3 px-4 rounded-full bg-[#D6FF3C] text-[#101127] font-bold flex items-center justify-center gap-2">
            <RotateCcw className="w-4 h-4" /> Retry Payment / Choose Another Method
          </a>
          <a href="/#shop" className="w-full py-2.5 px-4 rounded-full border border-slate-300 font-semibold flex items-center justify-center gap-2">
            <ShoppingCart className="w-4 h-4" /> Return to Storefront Cart
          </a>
          <a href="https://wa.me/919150234277" target="_blank" rel="noopener noreferrer" className="w-full py-2.5 px-4 rounded-full border border-slate-300 font-semibold flex items-center justify-center gap-2">
            <MessageCircle className="w-4 h-4" /> Contact Studio Support (+91 91502 34277)
          </a>
        </div>
      </div>
    </div>
  );
}

export default function PaymentFailedPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F6F9]" />}>
      <FailedContent />
    </Suspense>
  );
}
