-- Additive Migration: New Year 2027 & Reusable Festival Promotions Engine
-- IMPORTANT: All seeded campaigns and coupons start DISABLED (enabled = false / active = false)
-- so no unapproved discounts go live until the owner enables them in /admin/marketing.

-- 1. Promotional Campaigns (reusable for Pongal, Diwali, Christmas, New Year, etc.)
CREATE TABLE IF NOT EXISTS public.promotional_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  festival_type text NOT NULL DEFAULT 'new_year',
  enabled boolean NOT NULL DEFAULT false,
  headline text NOT NULL DEFAULT 'HELLO 2027!',
  subheadline text NOT NULL DEFAULT 'NEW YEAR. NEW STYLE. NEW YOU.',
  tagline text NOT NULL DEFAULT 'Celebrate 2027 with up to 27% OFF',
  brand_line text NOT NULL DEFAULT 'Your Ideas. Your Style. Your AIEL.',
  badge_text text NOT NULL DEFAULT 'NEW YEAR DEAL',
  theme_config jsonb NOT NULL DEFAULT '{"primary":"#101127","accent":"#D6FF3C","gold":"#F5C542","surface":"#0B0C1A","fireworks":true,"confetti":true,"popupEnabled":true,"announcementEnabled":true,"floatingButtonEnabled":true,"toastEnabled":true,"animationStyle":"festive"}'::jsonb,
  starts_at timestamptz NOT NULL DEFAULT '2027-01-01T00:00:00+05:30',
  ends_at timestamptz NOT NULL DEFAULT '2027-01-07T23:59:59+05:30',
  eligible_categories text[] NOT NULL DEFAULT ARRAY[
    'Regular round-neck T-shirts',
    'Oversized T-shirts',
    'Acid-wash T-shirts',
    'Polo T-shirts',
    'Customized T-shirts',
    'DTF heat transfers',
    'Personalized gifts',
    'Tote bags'
  ],
  exclude_wholesale boolean NOT NULL DEFAULT true,
  popup_config jsonb NOT NULL DEFAULT '{"title":"WELCOME TO 2027","subtitle":"Your New Year Surprise Awaits!","body":"Unlock up to 27% OFF on your favourite customized products.","couponCode":"NEWYEAR27","ctaText":"Claim My Discount","delayMs":4000}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Extend existing coupons table safely
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES public.promotional_campaigns(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS title text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS terms text,
  ADD COLUMN IF NOT EXISTS first_order_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS eligible_categories text[] DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS eligible_product_ids text[] DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS eligible_pincodes text[] DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS exclude_wholesale boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS starts_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_mega_offer boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scratch_to_reveal boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- 3. Promotional Banners & Rotating Announcement Messages
CREATE TABLE IF NOT EXISTS public.promotional_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid REFERENCES public.promotional_campaigns(id) ON DELETE CASCADE,
  placement text NOT NULL DEFAULT 'announcement_bar',
  message text NOT NULL,
  cta_text text,
  cta_href text DEFAULT '#shop',
  image_url text,
  bg_style text DEFAULT 'gradient-midnight-gold',
  sort_order integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true,
  click_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Promotional Notifications (Toast queue)
CREATE TABLE IF NOT EXISTS public.promotional_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid REFERENCES public.promotional_campaigns(id) ON DELETE CASCADE,
  notification_key text NOT NULL,
  icon text NOT NULL DEFAULT 'sparkles',
  title text NOT NULL,
  body text NOT NULL,
  cta_href text DEFAULT '#shop',
  enabled boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Coupon Redemptions (atomic per-order/per-customer tracking)
CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.promotional_campaigns(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  user_id uuid,
  customer_email text,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0,
  order_subtotal numeric(12,2) NOT NULL DEFAULT 0,
  redeemed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (coupon_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_coupon ON public.coupon_redemptions(coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_user ON public.coupon_redemptions(user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_email ON public.coupon_redemptions(customer_email);
CREATE INDEX IF NOT EXISTS idx_campaign_analytics_lookup ON public.promotional_banners(campaign_id, placement);

-- 6. Real Campaign Analytics Events
CREATE TABLE IF NOT EXISTS public.campaign_analytics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid REFERENCES public.promotional_campaigns(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  coupon_code text,
  banner_id uuid REFERENCES public.promotional_banners(id) ON DELETE SET NULL,
  user_id uuid,
  session_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_campaign_analytics_campaign_event ON public.campaign_analytics(campaign_id, event_type, created_at DESC);

-- 7. Enable RLS on all new tables
ALTER TABLE public.promotional_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotional_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotional_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_analytics ENABLE ROW LEVEL SECURITY;

-- Public read access ONLY for enabled campaigns/banners/notifications
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'promotional_campaigns' AND policyname = 'Public reads enabled campaigns') THEN
    CREATE POLICY "Public reads enabled campaigns" ON public.promotional_campaigns
      FOR SELECT USING (enabled = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'promotional_campaigns' AND policyname = 'Owner manages campaigns') THEN
    CREATE POLICY "Owner manages campaigns" ON public.promotional_campaigns
      FOR ALL USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'promotional_banners' AND policyname = 'Public reads enabled banners') THEN
    CREATE POLICY "Public reads enabled banners" ON public.promotional_banners
      FOR SELECT USING (enabled = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'promotional_banners' AND policyname = 'Owner manages banners') THEN
    CREATE POLICY "Owner manages banners" ON public.promotional_banners
      FOR ALL USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'promotional_notifications' AND policyname = 'Public reads enabled promo notifications') THEN
    CREATE POLICY "Public reads enabled promo notifications" ON public.promotional_notifications
      FOR SELECT USING (enabled = true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'promotional_notifications' AND policyname = 'Owner manages promo notifications') THEN
    CREATE POLICY "Owner manages promo notifications" ON public.promotional_notifications
      FOR ALL USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'coupon_redemptions' AND policyname = 'Users view own redemptions') THEN
    CREATE POLICY "Users view own redemptions" ON public.coupon_redemptions
      FOR SELECT USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'coupon_redemptions' AND policyname = 'Owner manages redemptions') THEN
    CREATE POLICY "Owner manages redemptions" ON public.coupon_redemptions
      FOR ALL USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'))
      WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'campaign_analytics' AND policyname = 'Owner views campaign analytics') THEN
    CREATE POLICY "Owner views campaign analytics" ON public.campaign_analytics
      FOR SELECT USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'owner'));
  END IF;
END $$;

-- 8. Seed New Year 2027 draft campaign (DISABLED by default — owner activates via /admin/marketing)
INSERT INTO public.promotional_campaigns (
  slug, name, festival_type, enabled, headline, subheadline, tagline, brand_line, badge_text, starts_at, ends_at
)
VALUES (
  'new-year-2027',
  'New Year 2027 Campaign',
  'new_year',
  false,
  'HELLO 2027!',
  'NEW YEAR. NEW STYLE. NEW YOU.',
  'Celebrate 2027 with up to 27% OFF',
  'Your Ideas. Your Style. Your AIEL.',
  'NEW YEAR DEAL',
  '2027-01-01T00:00:00+05:30',
  '2027-01-07T23:59:59+05:30'
)
ON CONFLICT (slug) DO NOTHING;

-- 9. Seed the 5 proposed draft coupons as DISABLED (active = false)
WITH ny AS (SELECT id FROM public.promotional_campaigns WHERE slug = 'new-year-2027' LIMIT 1)
INSERT INTO public.coupons (
  code, offer_category, type, value, min_order_value, max_discount, usage_limit, per_user_limit, active,
  campaign_id, title, description, terms, first_order_only, exclude_wholesale, starts_at, expires_at, is_mega_offer, scratch_to_reveal
)
SELECT * FROM (
  VALUES
    ('WELCOME27', 'festival', 'percentage', 10, 699, 100, 500, 1, false, (SELECT id FROM ny),
      'Welcome 2027 — 10% OFF', '10% off your first AIEL order above ₹699 (up to ₹100).',
      'First-time customers only. Cannot be stacked with other coupons. Excludes wholesale/bulk quotes.',
      true, true, '2027-01-01T00:00:00+05:30'::timestamptz, '2027-01-07T23:59:59+05:30'::timestamptz, false, false),
    ('HAPPY2027', 'festival', 'percentage', 15, 1499, 300, 500, 2, false, (SELECT id FROM ny),
      'Happy 2027 — 15% OFF', '15% off orders above ₹1,499 (up to ₹300).',
      'Valid on eligible retail & custom tee orders. Cannot be stacked.',
      false, true, '2027-01-01T00:00:00+05:30'::timestamptz, '2027-01-07T23:59:59+05:30'::timestamptz, false, false),
    ('AIEL2027', 'festival', 'percentage', 20, 1999, 450, 300, 2, false, (SELECT id FROM ny),
      'AIEL 2027 — 20% OFF', '20% off orders above ₹1,999 (up to ₹450).',
      'Valid on eligible categories. Excludes negotiated bulk quotes.',
      false, true, '2027-01-01T00:00:00+05:30'::timestamptz, '2027-01-07T23:59:59+05:30'::timestamptz, false, false),
    ('NEWYEAR27', 'festival', 'percentage', 27, 2499, 750, 200, 1, false, (SELECT id FROM ny),
      'MEGA OFFER — 27% OFF', '27% off orders above ₹2,499 (up to ₹750).',
      'Limited New Year 2027 Mega Offer. Valid 1–7 Jan 2027 IST. Cannot be stacked.',
      false, true, '2027-01-01T00:00:00+05:30'::timestamptz, '2027-01-07T23:59:59+05:30'::timestamptz, true, true),
    ('FREESHIP27', 'festival', 'free_shipping', 0, 1499, NULL, 500, 2, false, (SELECT id FROM ny),
      'Free Standard Delivery', 'Free standard delivery on orders above ₹1,499.',
      'Valid for serviceable delivery locations in India. Cannot be stacked.',
      false, true, '2027-01-01T00:00:00+05:30'::timestamptz, '2027-01-07T23:59:59+05:30'::timestamptz, false, false)
) AS v(code, offer_category, type, value, min_order_value, max_discount, usage_limit, per_user_limit, active, campaign_id, title, description, terms, first_order_only, exclude_wholesale, starts_at, expires_at, is_mega_offer, scratch_to_reveal)
WHERE NOT EXISTS (SELECT 1 FROM public.coupons c WHERE c.code = v.code);

-- 10. Seed Announcement Bar Rotating Messages (linked to draft campaign)
WITH ny AS (SELECT id FROM public.promotional_campaigns WHERE slug = 'new-year-2027' LIMIT 1)
INSERT INTO public.promotional_banners (campaign_id, placement, message, cta_text, cta_href, sort_order, enabled)
SELECT (SELECT id FROM ny), 'announcement_bar', msg, 'Shop Now', '#shop', ord, true
FROM (
  VALUES
    (1, '🎉 NEW YEAR 2027 SALE IS LIVE!'),
    (2, '🔥 FLAT 27% OFF ON ELIGIBLE ORDERS'),
    (3, '🎁 SPECIAL DISCOUNTS ON CUSTOMIZED T-SHIRTS'),
    (4, '⚡ LIMITED-TIME NEW YEAR OFFERS'),
    (5, '✨ START 2027 WITH YOUR OWN CUSTOM DESIGN')
) AS t(ord, msg)
WHERE NOT EXISTS (SELECT 1 FROM public.promotional_banners WHERE campaign_id = (SELECT id FROM ny) AND message = t.msg);

-- 11. Seed Notification Templates for Festive Toasts
WITH ny AS (SELECT id FROM public.promotional_campaigns WHERE slug = 'new-year-2027' LIMIT 1)
INSERT INTO public.promotional_notifications (campaign_id, notification_key, icon, title, body, cta_href, sort_order, enabled)
SELECT (SELECT id FROM ny), nkey, icn, ttl, bdy, href, ord, true
FROM (
  VALUES
    (1, 'sale_live', 'party', 'New Year Sale is Live!', 'Enjoy up to 27% OFF on eligible orders.', '#shop'),
    (2, 'coupon_ready', 'gift', 'Your special coupon is ready!', 'Tap to claim your discount.', '#aiel-offers'),
    (3, 'sale_ending', 'clock', 'Hurry! The New Year sale ends soon.', 'Lock in your custom tee before 7 Jan IST.', '#shop')
) AS n(ord, nkey, icn, ttl, bdy, href)
WHERE NOT EXISTS (SELECT 1 FROM public.promotional_notifications WHERE campaign_id = (SELECT id FROM ny) AND notification_key = n.nkey);
