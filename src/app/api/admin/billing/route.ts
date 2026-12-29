import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

function getCurrentFy() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

export async function GET() {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();

  const [docsRes, settingsRes, ordersRes] = await Promise.all([
    supabase.from('billing_documents').select('*').order('issued_at', { ascending: false }),
    supabase.from('store_settings').select('*').eq('id', 1).single(),
    supabase.from('orders').select('id, order_number, customer_name, total_amount').order('created_at', { ascending: false }).limit(50),
  ]);

  return NextResponse.json({
    documents: docsRes.data || [],
    settings: settingsRes.data || null,
    orders: ordersRes.data || [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;
  const supabase = await createClient();
  const body = await req.json();

  if (body.action === 'save_gst_settings') {
    const s = body.settings;
    const { data, error } = await supabase
      .from('store_settings')
      .update({
        business_name: s.business_name,
        seller_gstin: String(s.seller_gstin || '').toUpperCase(),
        seller_address: s.seller_address,
        seller_state: s.seller_state,
        seller_state_code: String(s.seller_state_code || '34').padStart(2, '0'),
        gst_verified: Boolean(s.gst_verified),
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ settings: data });
  }

  const docType = body.doc_type || 'tax_invoice';
  const fy = body.financial_year || getCurrentFy();

  const { data: settings } = await supabase.from('store_settings').select('*').eq('id', 1).single();
  const sellerStateCode = settings?.seller_state_code || '34';
  const buyerStateCode = String(body.buyer_state_code || sellerStateCode).padStart(2, '0');
  const intraState = sellerStateCode === buyerStateCode;

  const { data: docNumber, error: numErr } = await supabase.rpc('next_gst_document_number', {
    p_fy: fy,
    p_doc_type: docType,
  });
  if (numErr || !docNumber) return NextResponse.json({ error: numErr?.message || 'Failed to allocate invoice number' }, { status: 500 });

  const items = Array.isArray(body.items) ? body.items : [];
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const itemsSnapshot = items.map((it: Record<string, unknown>) => {
    const qty = Math.max(1, Number(it.qty || 1));
    const unitPrice = Math.max(0, Number(it.unit_price || 0));
    const gstRate = docType === 'quotation' ? 0 : Math.max(0, Number(it.gst_rate ?? 5));
    const taxable = Math.round(qty * unitPrice * 100) / 100;
    const cgst = intraState ? Math.round(taxable * (gstRate / 200) * 100) / 100 : 0;
    const sgst = intraState ? Math.round(taxable * (gstRate / 200) * 100) / 100 : 0;
    const igst = !intraState ? Math.round(taxable * (gstRate / 100) * 100) / 100 : 0;
    const total = Math.round((taxable + cgst + sgst + igst) * 100) / 100;
    taxableTotal += taxable;
    cgstTotal += cgst;
    sgstTotal += sgst;
    igstTotal += igst;
    return {
      description: String(it.description || 'Custom T-Shirt'),
      hsn_code: String(it.hsn_code || '6109'),
      qty,
      unit_price: unitPrice,
      taxable_value: taxable,
      gst_rate: gstRate,
      cgst,
      sgst,
      igst,
      total,
    };
  });

  const grandTotal = Math.round((taxableTotal + cgstTotal + sgstTotal + igstTotal) * 100) / 100;

  const { data: doc, error } = await supabase
    .from('billing_documents')
    .insert({
      order_id: body.order_id || null,
      doc_type: docType,
      doc_number: docNumber,
      financial_year: fy,
      seller_snapshot: {
        name: settings?.business_name || 'AIEL Design & Printing Studio',
        gstin: settings?.seller_gstin || '',
        address: settings?.seller_address || '',
        state: settings?.seller_state || 'Puducherry',
        state_code: sellerStateCode,
      },
      buyer_snapshot: {
        name: String(body.buyer_name || 'Customer'),
        phone: String(body.buyer_phone || ''),
        address: String(body.buyer_address || ''),
        state: String(body.buyer_state || 'Puducherry'),
        state_code: buyerStateCode,
        gstin: String(body.buyer_gstin || '').toUpperCase(),
      },
      items_snapshot: itemsSnapshot,
      taxable_total: taxableTotal,
      cgst_total: cgstTotal,
      sgst_total: sgstTotal,
      igst_total: igstTotal,
      grand_total: grandTotal,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ document: doc });
}
