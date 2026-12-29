import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createAdminServiceClient } from '@/lib/supabase/server';
import { getRazorpayClient } from '@/lib/razorpay/client';

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const adminDb = createAdminServiceClient();
  if (!adminDb) {
    return NextResponse.json({ error: 'Database service unavailable' }, { status: 503 });
  }

  try {
    const body = await req.json();
    const amountInr = Number(body.amount || 0);
    if (amountInr < 1) {
      return NextResponse.json({ error: 'Amount must be at least ₹1.' }, { status: 400 });
    }

    const rzp = getRazorpayClient();
    const link = await rzp.paymentLink.create({
      amount: Math.round(amountInr * 100),
      currency: 'INR',
      description: String(body.description || 'AIEL Design & Printing Studio Custom Order'),
      customer: {
        name: String(body.customerName || 'Customer'),
        contact: body.customerPhone ? `+91${String(body.customerPhone).replace(/\D/g, '').slice(-10)}` : undefined,
        email: body.customerEmail || undefined,
      },
      notify: {
        sms: Boolean(body.customerPhone),
        email: Boolean(body.customerEmail),
      },
      notes: {
        aiel_order_id: String(body.orderId || ''),
        channel: String(body.channel || 'whatsapp'),
      },
    });

    const { data: saved, error } = await adminDb
      .from('payment_links')
      .insert({
        order_id: body.orderId || null,
        razorpay_link_id: link.id,
        short_url: link.short_url,
        amount: amountInr,
        purpose: String(body.purpose || 'order_payment'),
        channel: body.channel || 'whatsapp',
        customer_name: String(body.customerName || ''),
        customer_phone: String(body.customerPhone || ''),
        customer_email: String(body.customerEmail || ''),
        status: link.status || 'created',
        created_by: auth.owner.userId,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    return NextResponse.json({ paymentLink: saved, shortUrl: link.short_url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create Razorpay payment link.' },
      { status: 500 }
    );
  }
}
