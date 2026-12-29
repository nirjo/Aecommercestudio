-- AIEL Design & Printing Studio — Razorpay Payment Gateway, Quotations, Advance/Balance, Webhooks & Audit Schema
-- Migration: 004_razorpay_payments

BEGIN;

-- 1. Extend store_settings with configurable advance & payment rules
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS advance_payment_mode TEXT NOT NULL DEFAULT 'full'
    CHECK (advance_payment_mode IN ('full', '50_percent', 'custom_percent', 'fixed_amount')),
  ADD COLUMN IF NOT EXISTS advance_custom_percent NUMERIC(5,2) NOT NULL DEFAULT 50.00
    CHECK (advance_custom_percent >= 0 AND advance_custom_percent <= 100),
  ADD COLUMN IF NOT EXISTS advance_fixed_amount NUMERIC(10,2) NOT NULL DEFAULT 500.00
    CHECK (advance_fixed_amount >= 0),
  ADD COLUMN IF NOT EXISTS cod_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS cash_pickup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS razorpay_mode TEXT NOT NULL DEFAULT 'test'
    CHECK (razorpay_mode IN ('test', 'live'));

-- 2. Extend orders with quotation / razorpay tracking & balance fields
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS is_customized BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS quotation_status TEXT NOT NULL DEFAULT 'not_required'
    CHECK (quotation_status IN ('not_required', 'pending_review', 'mockup_sent', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (remaining_balance >= 0),
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS refund_status TEXT NOT NULL DEFAULT 'none'
    CHECK (refund_status IN ('none', 'requested', 'partial', 'full'));

-- 3. Quotations table for customized T-shirt approval workflow
CREATE TABLE IF NOT EXISTS public.quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_number TEXT NOT NULL UNIQUE,
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone VARCHAR(20) NOT NULL DEFAULT '',
  package_name TEXT NOT NULL DEFAULT 'Signature',
  customization_notes TEXT NOT NULL DEFAULT '',
  artwork_path TEXT NOT NULL DEFAULT '',
  mockup_url TEXT NOT NULL DEFAULT '',
  estimated_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  quoted_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  gst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  delivery_charge NUMERIC(12,2) NOT NULL DEFAULT 0,
  final_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  advance_required NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'artwork_reviewed', 'mockup_sent', 'approved', 'rejected', 'expired')),
  customer_approved_at TIMESTAMPTZ,
  approved_by_owner_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Extend payments table with Razorpay fields, fee/settlement tracking & idempotency
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS razorpay_signature TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS transaction_ref TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS order_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS remaining_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_type TEXT NOT NULL DEFAULT 'full'
    CHECK (payment_type IN ('full', 'advance', 'balance', 'cod', 'cash_pickup', 'payment_link')),
  ADD COLUMN IF NOT EXISTS gateway_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gateway_tax NUMERIC(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS settlement_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS settlement_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (settlement_status IN ('pending', 'settled', 'not_applicable'));

-- Unique index on non-empty razorpay_payment_id to prevent duplicate payment capture
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_rzp_payment_id
  ON public.payments (razorpay_payment_id)
  WHERE razorpay_payment_id <> '';

-- 5. Payment Attempts (server-side Razorpay order & attempt tracking)
CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  razorpay_order_id TEXT NOT NULL UNIQUE,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  currency VARCHAR(3) NOT NULL DEFAULT 'INR',
  payment_type TEXT NOT NULL DEFAULT 'full',
  status TEXT NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'attempted', 'captured', 'failed', 'cancelled', 'expired')),
  error_code TEXT NOT NULL DEFAULT '',
  error_description TEXT NOT NULL DEFAULT '',
  receipt TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Razorpay Payment Links (for WhatsApp, Instagram, Walk-in & Remaining Balance)
CREATE TABLE IF NOT EXISTS public.payment_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  razorpay_link_id TEXT NOT NULL UNIQUE,
  short_url TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  purpose TEXT NOT NULL DEFAULT 'order_payment',
  channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'instagram', 'walk_in', 'email', 'balance')),
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone VARCHAR(20) NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'partially_paid', 'paid', 'cancelled', 'expired')),
  paid_at TIMESTAMPTZ,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Refunds table (full & partial Razorpay + manual refunds)
CREATE TABLE IF NOT EXISTS public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
  razorpay_payment_id TEXT NOT NULL DEFAULT '',
  razorpay_refund_id TEXT NOT NULL DEFAULT '',
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  refund_type TEXT NOT NULL DEFAULT 'full' CHECK (refund_type IN ('full', 'partial')),
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'processed', 'failed')),
  initiated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

-- 8. Webhook Events table (idempotent deduplication by event_id)
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'razorpay',
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('processed', 'ignored', 'failed')),
  error_message TEXT NOT NULL DEFAULT '',
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Payment Audit Logs
CREATE TABLE IF NOT EXISTS public.payment_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_payment_attempts_order ON public.payment_attempts(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_links_order ON public.payment_links(order_id);
CREATE INDEX IF NOT EXISTS idx_refunds_order ON public.refunds(order_id);
CREATE INDEX IF NOT EXISTS idx_webhook_events_type ON public.webhook_events(event_type, received_at DESC);

-- Enable RLS
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_audit_logs ENABLE ROW LEVEL SECURITY;

-- Policies: Owner full access; customers read own quotations/payments/refunds
CREATE POLICY "Owner full quotations" ON public.quotations FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
CREATE POLICY "Users read own quotations" ON public.quotations FOR SELECT TO authenticated USING ((SELECT auth.uid()) = customer_id OR public.is_owner());

CREATE POLICY "Owner full payment_attempts" ON public.payment_attempts FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
CREATE POLICY "Users read own payment_attempts" ON public.payment_attempts FOR SELECT TO authenticated USING ((SELECT auth.uid()) = customer_id OR public.is_owner());

CREATE POLICY "Owner full payment_links" ON public.payment_links FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
CREATE POLICY "Owner full refunds" ON public.refunds FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
CREATE POLICY "Users read own refunds" ON public.refunds FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.customer_id = (SELECT auth.uid()) OR public.is_owner())));

CREATE POLICY "Owner full webhook_events" ON public.webhook_events FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
CREATE POLICY "Owner full payment_audit_logs" ON public.payment_audit_logs FOR ALL TO authenticated USING (public.is_owner()) WITH CHECK (public.is_owner());
CREATE POLICY "Users read own payments" ON public.payments FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.customer_id = (SELECT auth.uid()) OR public.is_owner())));

-- Transactional helper for atomic stock deduction on payment capture
CREATE OR REPLACE FUNCTION public.deduct_order_stock(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_already BOOLEAN;
  v_item RECORD;
BEGIN
  SELECT stock_deducted INTO v_already FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF v_already IS NULL THEN
    RETURN FALSE;
  END IF;
  IF v_already THEN
    RETURN TRUE;
  END IF;

  FOR v_item IN SELECT variant_id, qty, product_name FROM public.order_items WHERE order_id = p_order_id LOOP
    IF v_item.variant_id IS NOT NULL THEN
      UPDATE public.product_variants
      SET available_stock = GREATEST(0, available_stock - v_item.qty),
          stock_consumed = stock_consumed + v_item.qty,
          updated_at = NOW()
      WHERE id = v_item.variant_id;
    END IF;
  END LOOP;

  UPDATE public.orders SET stock_deducted = TRUE, updated_at = NOW() WHERE id = p_order_id;
  RETURN TRUE;
END;
$$;

COMMIT;
