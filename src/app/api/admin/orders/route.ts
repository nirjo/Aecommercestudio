import { NextRequest, NextResponse } from 'next/server';
import { requireOwnerApi } from '@/lib/auth/owner';
import { createClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
  const stage = req.nextUrl.searchParams.get('stage') || '';

  let query = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false });
  if (stage) query = query.eq('production_stage', stage);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const filtered = q
    ? (data || []).filter(
        (o) =>
          o.order_number.toLowerCase().includes(q) ||
          (o.customer_name || '').toLowerCase().includes(q) ||
          (o.customer_phone || '').toLowerCase().includes(q)
      )
    : data || [];

  return NextResponse.json({ orders: filtered });
}

export async function POST(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const body = await req.json();

  // Create manual order (walk-in, Instagram, WhatsApp)
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return NextResponse.json({ error: 'At least one item is required.' }, { status: 400 });

  const { data: settings } = await supabase.from('store_settings').select('seller_state_code').eq('id', 1).single();
  const sellerStateCode = settings?.seller_state_code || '34';
  const buyerStateCode = String(body.buyer_state_code || sellerStateCode);
  const intraState = sellerStateCode === buyerStateCode;

  let subtotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let cogsTotal = 0;

  const preparedItems = items.map((it: Record<string, unknown>) => {
    const qty = Math.max(1, Number(it.qty || 1));
    const unitPrice = Math.max(0, Number(it.unit_price || 499));
    const unitCost = Math.max(0, Number(it.unit_cost || 190));
    const gstRate = Math.max(0, Number(it.gst_rate ?? 5));
    const taxable = Math.round(qty * unitPrice * 100) / 100;
    const cgst = intraState ? Math.round(taxable * (gstRate / 200) * 100) / 100 : 0;
    const sgst = intraState ? Math.round(taxable * (gstRate / 200) * 100) / 100 : 0;
    const igst = !intraState ? Math.round(taxable * (gstRate / 100) * 100) / 100 : 0;
    const lineTotal = Math.round((taxable + cgst + sgst + igst) * 100) / 100;

    subtotal += taxable;
    taxableTotal += taxable;
    cgstTotal += cgst;
    sgstTotal += sgst;
    igstTotal += igst;
    cogsTotal += qty * unitCost;

    return {
      product_id: it.product_id || null,
      variant_id: it.variant_id || null,
      product_name: String(it.product_name || 'Custom Tee'),
      fit: String(it.fit || 'Regular'),
      color: String(it.color || 'Black'),
      size: String(it.size || 'M'),
      print_size: String(it.print_size || 'A4'),
      placement: String(it.placement || 'Centre front'),
      custom_text: String(it.custom_text || ''),
      hsn_code: String(it.hsn_code || '6109'),
      gst_rate: gstRate,
      qty,
      unit_price: unitPrice,
      unit_cost: unitCost,
      taxable_value: taxable,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: igst,
      line_total: lineTotal,
    };
  });

  const shipping = Math.max(0, Number(body.shipping_amount || 0));
  const discount = Math.max(0, Number(body.discount_amount || 0));
  const totalAmount = Math.max(0, Math.round((taxableTotal + cgstTotal + sgstTotal + igstTotal + shipping - discount) * 100) / 100);
  const orderNumber = `AIEL-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

  const { data: order, error: ordErr } = await supabase
    .from('orders')
    .insert({
      order_number: orderNumber,
      source: body.source || 'walk_in',
      customer_name: String(body.customer_name || 'Walk-in Customer'),
      customer_phone: String(body.customer_phone || ''),
      customer_email: String(body.customer_email || ''),
      buyer_gstin: String(body.buyer_gstin || ''),
      production_stage: body.production_stage || 'new_order',
      payment_status: body.payment_status || 'pending',
      payment_method: body.payment_method || 'upi',
      fulfillment_mode: body.fulfillment_mode || 'pickup',
      shipping_address: body.shipping_address || {},
      estimated_completion_date: body.estimated_completion_date || null,
      subtotal,
      discount_amount: discount,
      shipping_amount: shipping,
      taxable_amount: taxableTotal,
      cgst_amount: cgstTotal,
      sgst_amount: sgstTotal,
      igst_amount: igstTotal,
      total_amount: totalAmount,
      paid_amount: Number(body.paid_amount || 0),
      cogs_amount: cogsTotal,
      printing_cost_amount: Math.max(0, Number(body.printing_cost_amount || 0)),
      internal_notes: String(body.internal_notes || ''),
      status_history: [{ stage: body.production_stage || 'new_order', at: new Date().toISOString(), by: auth.owner.email }],
    })
    .select()
    .single();

  if (ordErr || !order) return NextResponse.json({ error: ordErr?.message || 'Failed to create order' }, { status: 400 });

  await supabase.from('order_items').insert(preparedItems.map((pi: Record<string, unknown>) => ({ ...pi, order_id: order.id })));

  await supabase.from('audit_logs').insert({
    actor_id: auth.owner.userId,
    action: 'create_manual_order',
    entity_type: 'orders',
    entity_id: order.id,
  });

  return NextResponse.json({ order });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireOwnerApi();
  if ('error' in auth) return auth.error;

  const supabase = await createClient();
  const body = await req.json();
  if (!body.id) return NextResponse.json({ error: 'Order id required' }, { status: 400 });

  const { data: current } = await supabase.from('orders').select('*, order_items(*)').eq('id', body.id).single();
  if (!current) return NextResponse.json({ error: 'Order not found' }, { status: 404 });

  const nextStage = body.production_stage || current.production_stage;
  const history = Array.isArray(current.status_history) ? [...current.status_history] : [];
  if (nextStage !== current.production_stage) {
    history.push({ stage: nextStage, at: new Date().toISOString(), by: auth.owner.email });
  }

  // Atomic stock deduction on confirmation/printing & restoration on cancel/return (prevent duplicates via stock_deducted flag)
  let stockDeducted = Boolean(current.stock_deducted);
  const confirmStages = ['payment_confirmed', 'dtf_printing', 'heat_press', 'quality_inspection', 'packaging', 'ready_for_pickup', 'shipped', 'delivered', 'completed'];
  const restoreStages = ['cancelled', 'returned', 'refunded'];

  if (confirmStages.includes(nextStage) && !stockDeducted) {
    for (const item of current.order_items || []) {
      if (item.variant_id) {
        const { data: v } = await supabase.from('product_variants').select('available_stock, stock_consumed').eq('id', item.variant_id).single();
        if (v) {
          if (Number(v.available_stock) < Number(item.qty)) {
            return NextResponse.json({ error: `Insufficient stock for ${item.product_name} (${item.color}/${item.size}).` }, { status: 409 });
          }
          await supabase
            .from('product_variants')
            .update({
              available_stock: Number(v.available_stock) - Number(item.qty),
              stock_consumed: Number(v.stock_consumed) + Number(item.qty),
            })
            .eq('id', item.variant_id);
          await supabase.from('stock_movements').insert({
            variant_id: item.variant_id,
            movement_type: 'order_deduct',
            delta: -Number(item.qty),
            reason: `Order ${current.order_number} moved to ${nextStage}`,
            order_id: current.id,
            created_by: auth.owner.userId,
          });
        }
      }
    }
    stockDeducted = true;
  } else if (restoreStages.includes(nextStage) && stockDeducted) {
    for (const item of current.order_items || []) {
      if (item.variant_id) {
        const { data: v } = await supabase.from('product_variants').select('available_stock, stock_consumed').eq('id', item.variant_id).single();
        if (v) {
          await supabase
            .from('product_variants')
            .update({
              available_stock: Number(v.available_stock) + Number(item.qty),
              stock_consumed: Math.max(0, Number(v.stock_consumed) - Number(item.qty)),
            })
            .eq('id', item.variant_id);
          await supabase.from('stock_movements').insert({
            variant_id: item.variant_id,
            movement_type: 'order_restore',
            delta: Number(item.qty),
            reason: `Order ${current.order_number} ${nextStage}`,
            order_id: current.id,
            created_by: auth.owner.userId,
          });
        }
      }
    }
    stockDeducted = false;
  }

  const { data: updated, error } = await supabase
    .from('orders')
    .update({
      production_stage: nextStage,
      payment_status: body.payment_status ?? current.payment_status,
      tracking_number: body.tracking_number ?? current.tracking_number,
      awb_number: body.awb_number ?? current.awb_number,
      internal_notes: body.internal_notes ?? current.internal_notes,
      estimated_completion_date: body.estimated_completion_date ?? current.estimated_completion_date,
      stock_deducted: stockDeducted,
      status_history: history,
      updated_at: new Date().toISOString(),
    })
    .eq('id', body.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ order: updated });
}
