(function () {
  'use strict';

  const DISMISS_BAR_KEY = 'aiel-promo-bar-dismissed';
  const POPUP_DAY_KEY = 'aiel-promo-popup-day';
  const POPUP_NEVER_KEY = 'aiel-promo-popup-never';
  const TOAST_LAST_KEY = 'aiel-promo-toast-last';
  const EXCLUDED_PATHS = ['/checkout', '/payment', '/login', '/register', '/admin'];

  if (EXCLUDED_PATHS.some((p) => window.location.pathname.startsWith(p))) {
    return;
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function track(campaignId, eventType, extra) {
    try {
      fetch('/api/promotions/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ campaign_id: campaignId, event_type: eventType }, extra || {})),
      }).catch(() => {});
    } catch (_) {}
  }

  function formatCountdown(targetMs) {
    const diff = Math.max(0, targetMs - Date.now());
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return { d, h, m, s, diff };
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function copyCoupon(code, btn, campaignId) {
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => {});
    if (btn) {
      const prev = btn.textContent;
      btn.textContent = '✓ Copied!';
      setTimeout(() => { btn.textContent = prev; }, 1800);
    }
    track(campaignId, 'coupon_copy', { coupon_code: code });
  }

  function renderAnnouncementBar(campaign, banners, phase) {
    if (sessionStorage.getItem(DISMISS_BAR_KEY) === campaign.id) return null;
    if (campaign.theme_config?.announcementEnabled === false) return null;
    const msgs = banners.filter((b) => b.placement === 'announcement_bar');
    if (!msgs.length) return null;

    const bar = document.createElement('div');
    bar.id = 'aiel-promo-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Promotional announcement');
    bar.innerHTML = `
      <div class="aiel-pbar-inner">
        <span class="aiel-pbar-msg" id="aielPbarMsg">${esc(msgs[0].message)}</span>
        <span class="aiel-pbar-timer" id="aielPbarTimer"></span>
        <a class="aiel-pbar-cta" href="${esc(msgs[0].cta_href || '#shop')}" id="aielPbarCta">${esc(msgs[0].cta_text || 'Shop Now')}</a>
        <button type="button" class="aiel-pbar-close" aria-label="Dismiss promotional bar" id="aielPbarClose">×</button>
      </div>`;
    document.body.prepend(bar);

    let idx = 0;
    const msgEl = bar.querySelector('#aielPbarMsg');
    const ctaEl = bar.querySelector('#aielPbarCta');
    ctaEl.addEventListener('click', () => {
      track(campaign.id, 'banner_click', { banner_id: msgs[idx].id });
    });
    bar.querySelector('#aielPbarClose').addEventListener('click', () => {
      sessionStorage.setItem(DISMISS_BAR_KEY, campaign.id);
      bar.remove();
    });

    if (msgs.length > 1) {
      setInterval(() => {
        if (document.hidden || !document.body.contains(bar)) return;
        idx = (idx + 1) % msgs.length;
        msgEl.style.opacity = '0';
        setTimeout(() => {
          msgEl.textContent = msgs[idx].message;
          ctaEl.href = msgs[idx].cta_href || '#shop';
          msgEl.style.opacity = '1';
        }, 200);
      }, 4000);
    }

    return bar.querySelector('#aielPbarTimer');
  }

  function renderOffersSection(campaign, coupons, phase) {
    const shopSection = document.getElementById('shop');
    if (!shopSection || document.getElementById('aiel-offers')) return null;

    const section = document.createElement('section');
    section.id = 'aiel-offers';
    section.setAttribute('aria-label', campaign.name);

    const cardsHtml = coupons.map((c) => {
      const label = c.type === 'free_shipping' ? 'FREE SHIPPING' : c.type === 'flat' ? `₹${c.value} OFF` : `${c.value}% OFF`;
      const codeDisplay = c.scratch_to_reveal
        ? `<button type="button" class="aiel-scratch-mask" data-reveal-code="${esc(c.code)}">Tap to Reveal</button>`
        : `<span>${esc(c.code)}</span>`;
      return `
        <article class="aiel-coupon-card ${c.is_mega_offer ? 'mega' : ''}">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
              <span class="aiel-coupon-pct">${esc(label)}</span>
              ${c.is_mega_offer ? '<span style="font-size:.68rem;font-weight:800;padding:3px 8px;border-radius:999px;background:#f5c542;color:#101127">MEGA OFFER</span>' : ''}
            </div>
            <div style="font-weight:700;font-size:.95rem;margin-bottom:4px">${esc(c.title || c.code)}</div>
            <p style="font-size:.82rem;color:rgba(255,255,255,0.8);margin:0">${esc(c.description || `Min order ₹${c.min_order_value}`)}</p>
          </div>
          <div>
            <div class="aiel-coupon-code-row">
              ${codeDisplay}
              <button type="button" class="aiel-coupon-copy" data-copy-coupon="${esc(c.code)}">Copy</button>
            </div>
            <p class="aiel-coupon-terms" style="margin-top:8px">${esc(c.terms || 'Single coupon per order.')}</p>
          </div>
        </article>`;
    }).join('');

    section.innerHTML = `
      <div class="aiel-fest-wrap">
        <div class="aiel-fest-head">
          <div class="aiel-fest-badge">✨ ${esc(campaign.badge_text || 'LIMITED OFFER')}</div>
          <h2 class="aiel-fest-title">${esc(campaign.headline || 'HELLO 2027!')}</h2>
          <div class="aiel-fest-sub">${esc(campaign.subheadline || 'NEW YEAR. NEW STYLE. NEW YOU.')}</div>
          <p class="aiel-fest-tag">${esc(campaign.tagline || 'Celebrate 2027 with up to 27% OFF')} · ${esc(campaign.brand_line || 'Your Ideas. Your Style. Your AIEL.')}</p>
          <p id="aielCdLabel" style="font-size:.8rem;color:rgba(255,255,255,0.72);margin-top:12px">${phase === 'before' ? 'Something exciting is coming in 2027!' : 'New Year Flash Sale Ends In'}</p>
          <div class="aiel-countdown-grid" id="aielMainCd">
            <div class="aiel-cd-box"><strong id="cdD">00</strong><span>Days</span></div>
            <div class="aiel-cd-box"><strong id="cdH">00</strong><span>Hours</span></div>
            <div class="aiel-cd-box"><strong id="cdM">00</strong><span>Minutes</span></div>
            <div class="aiel-cd-box"><strong id="cdS">00</strong><span>Seconds</span></div>
          </div>
          <div class="aiel-fest-ctas">
            <a class="btn lime" href="#shop">Shop Now</a>
            <button type="button" class="btn outline" style="color:#fff;border-color:#f5c542" data-custom="0">Customize Your T-Shirt</button>
          </div>
        </div>
        ${coupons.length ? `<div class="aiel-coupons-grid">${cardsHtml}</div>` : ''}
      </div>`;

    shopSection.parentNode.insertBefore(section, shopSection);

    section.addEventListener('click', (e) => {
      const revealBtn = e.target.closest('[data-reveal-code]');
      if (revealBtn) {
        const span = document.createElement('span');
        span.textContent = revealBtn.dataset.revealCode;
        revealBtn.replaceWith(span);
        return;
      }
      const copyBtn = e.target.closest('[data-copy-coupon]');
      if (copyBtn) {
        copyCoupon(copyBtn.dataset.copyCoupon, copyBtn, campaign.id);
      }
    });

    return {
      d: section.querySelector('#cdD'),
      h: section.querySelector('#cdH'),
      m: section.querySelector('#cdM'),
      s: section.querySelector('#cdS'),
    };
  }

  function renderFloatingOffers(campaign, coupons) {
    if (!coupons.length || campaign.theme_config?.floatingButtonEnabled === false) return;
    const fab = document.createElement('button');
    fab.id = 'aiel-offers-fab';
    fab.type = 'button';
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-controls', 'aiel-offers-drawer');
    fab.innerHTML = `🎁 OFFERS <span class="fab-badge">${coupons.length}</span>`;
    document.body.appendChild(fab);

    const drawer = document.createElement('div');
    drawer.id = 'aiel-offers-drawer';
    drawer.hidden = true;
    drawer.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <strong style="font-size:.95rem;color:#ffe89e">Available Coupons (${coupons.length})</strong>
        <button type="button" id="aielCloseDrawer" style="color:#fff;font-size:1.2rem;cursor:pointer" aria-label="Close offers drawer">×</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        ${coupons.map((c) => `
          <div style="padding:12px;border-radius:14px;border:1px dashed rgba(245,197,66,0.5);background:rgba(255,255,255,0.05)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <strong style="color:#d6ff3c;font-size:.86rem">${esc(c.code)}</strong>
              <button type="button" class="aiel-coupon-copy" data-drawer-copy="${esc(c.code)}">Copy</button>
            </div>
            <div style="font-size:.76rem;color:rgba(255,255,255,0.82);margin-top:4px">${esc(c.title || c.description || '')}</div>
          </div>`).join('')}
      </div>`;
    document.body.appendChild(drawer);

    fab.addEventListener('click', () => {
      const open = drawer.hidden;
      drawer.hidden = !open;
      fab.setAttribute('aria-expanded', String(open));
      if (open) track(campaign.id, 'offer_drawer_open');
    });
    drawer.querySelector('#aielCloseDrawer').addEventListener('click', () => {
      drawer.hidden = true;
      fab.setAttribute('aria-expanded', 'false');
    });
    drawer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-drawer-copy]');
      if (btn) copyCoupon(btn.dataset.drawerCopy, btn, campaign.id);
    });
  }

  function maybeShowPopup(campaign) {
    if (campaign.theme_config?.popupEnabled === false) return;
    if (localStorage.getItem(POPUP_NEVER_KEY) === campaign.id) return;
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(POPUP_DAY_KEY) === `${campaign.id}:${today}`) return;

    const cfg = campaign.popup_config || {};
    const delay = Math.max(1500, Number(cfg.delayMs || 4000));
    setTimeout(() => {
      if (document.querySelector('dialog[open]')) return;
      localStorage.setItem(POPUP_DAY_KEY, `${campaign.id}:${today}`);
      track(campaign.id, 'popup_view');

      const backdrop = document.createElement('div');
      backdrop.id = 'aiel-fest-popup-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.innerHTML = `
        <div id="aiel-fest-popup">
          <button type="button" class="aiel-popup-close" id="aielPopClose" aria-label="Close offer popup">×</button>
          <div style="font-size:2.4rem;margin-bottom:6px">🎁</div>
          <h3 style="font-size:1.5rem;font-weight:800;color:#ffe89e;margin:0">${esc(cfg.title || 'WELCOME TO 2027')}</h3>
          <p style="font-size:.92rem;color:#d6ff3c;font-weight:700;margin:6px 0">${esc(cfg.subtitle || 'Your New Year Surprise Awaits!')}</p>
          <p style="font-size:.86rem;color:rgba(255,255,255,0.82);margin:0 0 16px">${esc(cfg.body || 'Unlock special offers on your favourite customized products.')}</p>
          <div class="aiel-coupon-code-row" style="justify-content:center;margin-bottom:14px">
            <span>${esc(cfg.couponCode || 'NEWYEAR27')}</span>
            <button type="button" class="aiel-coupon-copy" id="aielPopCopy">Copy</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            <a class="btn lime" href="#shop" id="aielPopClaim">${esc(cfg.ctaText || 'Claim My Discount')}</a>
            <button type="button" id="aielPopNever" style="font-size:.74rem;color:rgba(255,255,255,0.65);cursor:pointer">Don’t show again</button>
          </div>
        </div>`;
      document.body.appendChild(backdrop);

      const close = () => backdrop.remove();
      backdrop.querySelector('#aielPopClose').addEventListener('click', close);
      backdrop.querySelector('#aielPopClaim').addEventListener('click', () => {
        track(campaign.id, 'popup_claim', { coupon_code: cfg.couponCode });
        close();
      });
      backdrop.querySelector('#aielPopCopy').addEventListener('click', (e) => {
        copyCoupon(cfg.couponCode || 'NEWYEAR27', e.target, campaign.id);
      });
      backdrop.querySelector('#aielPopNever').addEventListener('click', () => {
        localStorage.setItem(POPUP_NEVER_KEY, campaign.id);
        close();
      });
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
      document.addEventListener('keydown', function onEsc(e) {
        if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onEsc); }
      });
    }, delay);
  }

  function maybeShowToast(campaign, notifications) {
    if (!notifications.length || campaign.theme_config?.toastEnabled === false) return;
    const last = Number(localStorage.getItem(TOAST_LAST_KEY) || 0);
    if (Date.now() - last < 60_000) return;

    setTimeout(() => {
      if (document.hidden || document.querySelector('dialog[open]')) return;
      const n = notifications[0];
      localStorage.setItem(TOAST_LAST_KEY, String(Date.now()));
      const toast = document.createElement('div');
      toast.id = 'aiel-fest-toast';
      toast.setAttribute('role', 'status');
      toast.innerHTML = `
        <div style="font-size:1.3rem">🎉</div>
        <div style="flex:1">
          <strong>${esc(n.title)}</strong>
          <span>${esc(n.body)}</span>
        </div>
        <button type="button" aria-label="Close notification" style="color:#fff;cursor:pointer;font-size:1rem">×</button>`;
      document.body.appendChild(toast);
      const timer = setTimeout(() => toast.remove(), 7000);
      toast.addEventListener('mouseenter', () => clearTimeout(timer));
      toast.querySelector('button').addEventListener('click', () => toast.remove());
    }, 12000);
  }

  async function init() {
    try {
      const res = await fetch('/api/promotions/active', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.active || !data.campaign) return;

      const { campaign, phase, coupons, banners, notifications } = data;
      const targetMs = new Date(phase === 'before' ? campaign.starts_at : campaign.ends_at).getTime();

      const pbarTimerEl = renderAnnouncementBar(campaign, banners || [], phase);
      const cdEls = renderOffersSection(campaign, coupons || [], phase);
      renderFloatingOffers(campaign, coupons || []);
      maybeShowPopup(campaign);
      maybeShowToast(campaign, notifications || []);

      function tick() {
        const c = formatCountdown(targetMs);
        if (pbarTimerEl) {
          pbarTimerEl.textContent = `${pad(c.d)}d ${pad(c.h)}h ${pad(c.m)}m ${pad(c.s)}s`;
        }
        if (cdEls) {
          cdEls.d.textContent = pad(c.d);
          cdEls.h.textContent = pad(c.h);
          cdEls.m.textContent = pad(c.m);
          cdEls.s.textContent = pad(c.s);
        }
      }
      tick();
      setInterval(() => {
        if (!document.hidden) tick();
      }, 1000);
    } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
