'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Download, MessageCircle, Package, ShoppingBag } from 'lucide-react';
import { jsPDF } from 'jspdf';

function SuccessContent() {
  const sp = useSearchParams();
  const orderId = sp.get('orderId') || '';
  const txRef = sp.get('tx') || '';
  const isOffline = sp.get('offline') === '1';

  const [data, setData] = useState<{
    order: Record<string, unknown>;
    payments: Record<string, unknown>[];
    documents: Record<string, unknown>[];
  } | null>(null);

  useEffect(() => {
    if (!orderId) return;
    fetch(`/api/razorpay/payment-status?orderId=${encodeURIComponent(orderId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => {});
  }, [orderId]);

  const order = data?.order;
  const latestPay = data?.payments?.[0];

  function downloadReceipt() {
    if (!order) return;
    const pdf = new jsPDF();
    pdf.setFillColor(16, 17, 39);
    pdf.rect(14, 14, 182, 22, 'F');
    pdf.setTextColor(214, 255, 60);
    pdf.setFontSize(14);
    pdf.text('AIEL DESIGN & PRINTING STUDIO — PAYMENT RECEIPT', 18, 27);
    pdf.setTextColor(16, 17, 39);
    pdf.setFontSize(10);
    pdf.text(`Order Number: ${order.order_number}`, 14, 48);
    pdf.text(`Customer: ${order.customer_name} (${order.customer_phone})`, 14, 55);
    pdf.text(`Transaction Ref: ${latestPay?.razorpay_payment_id || txRef || 'Offline / COD'}`, 14, 62);
    pdf.text(`Amount Paid: Rs. ${latestPay?.amount || order.paid_amount || 0}`, 14, 69);
    pdf.text(`Remaining Balance: Rs. ${order.remaining_balance || 0}`, 14, 76);
    pdf.text(`Order Total: Rs. ${order.total_amount}`, 14, 83);
    pdf.save(`AIEL-Receipt-${order.order_number}.pdf`);
  }

  return (
    <div className="min-h-screen bg-[#F6F6F9] flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200 shadow-lg p-6 md:p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto animate-bounce">
          <CheckCircle2 className="w-10 h-10" />
        </div>
        <div>
          <span className="inline-block px-3 py-0.5 rounded-full bg-[#D6FF3C] text-[#101127] text-xs font-bold mb-2">
            {isOffline ? 'ORDER CONFIRMED' : 'PAYMENT SUCCESSFUL'}
          </span>
          <h1 className="text-2xl font-bold text-[#101127]">
            {isOffline ? 'Your order is confirmed!' : 'Thank you for choosing AIEL Design & Printing Studio!'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {order
              ? `Your ${isOffline ? 'order' : `payment of ₹${latestPay?.amount || order.paid_amount}`} has been received successfully. Your order is confirmed.`
              : 'Loading your confirmed order summary...'}
          </p>
        </div>

        {order && (
          <div className="bg-[#F6F6F9] rounded-2xl p-4 text-left text-xs space-y-2 border border-slate-200">
            <div className="flex justify-between"><span>Order Number</span><strong>{String(order.order_number)}</strong></div>
            <div className="flex justify-between"><span>Transaction Reference</span><strong className="font-mono">{String(latestPay?.razorpay_payment_id || txRef || 'COD / Cash')}</strong></div>
            <div className="flex justify-between"><span>Amount Paid</span><strong className="text-emerald-700">₹{Number(latestPay?.amount || order.paid_amount || 0)}</strong></div>
            <div className="flex justify-between"><span>Remaining Balance</span><strong>₹{Number(order.remaining_balance || 0)}</strong></div>
            <div className="flex justify-between border-t pt-2"><span>Total Order Value</span><strong>₹{Number(order.total_amount || 0)}</strong></div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <button type="button" onClick={downloadReceipt} disabled={!order} className="py-2.5 px-4 rounded-xl bg-[#101127] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Download className="w-4 h-4" /> Download Receipt
          </button>
          <a href="/orders/" className="py-2.5 px-4 rounded-xl border border-slate-300 font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50">
            <Package className="w-4 h-4" /> Track Order
          </a>
          <a href="/" className="py-2.5 px-4 rounded-xl bg-[#D6FF3C] text-[#101127] font-bold flex items-center justify-center gap-1.5">
            <ShoppingBag className="w-4 h-4" /> Continue Shopping
          </a>
          <a href={`https://wa.me/919150234277?text=${encodeURIComponent(`Hi AIEL! I just placed order ${order?.order_number || ''}.`)}`} target="_blank" rel="noopener noreferrer" className="py-2.5 px-4 rounded-xl border border-slate-300 font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50">
            <MessageCircle className="w-4 h-4" /> Contact AIEL
          </a>
        </div>
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F6F6F9] flex items-center justify-center text-sm">Loading receipt...</div>}>
      <SuccessContent />
    </Suspense>
  );
}
