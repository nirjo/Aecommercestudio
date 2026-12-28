'use strict';
document.addEventListener('DOMContentLoaded', async () => {
  if (!window.AIEL) return;
  const { api, esc, inr, getGuestWishlist, setGuestWishlist, getBag, setBag, getMe } = window.AIEL;

  let config = { featureFlags: {}, seller: {} };
  let products = [];
  let user = null;
  let wishlistIds = new Set(getGuestWishlist());
  let addresses = [];
  let appliedCoupon = null;
  let lastOrderConfirmation = null;

  try {
    const [cfg, cat, me] = await Promise.all([
      api('/api/config'),
      api('/api/products'),
      getMe()
    ]);
    config = cfg || config;
    products = cat.products || [];
    user = me;
    if (user) {
      if (wishlistIds.size > 0) {
        const merged = await api('/api/wishlist/merge', { method: 'POST', body: { productIds: [...wishlistIds] } });
        wishlistIds = new Set(merged.productIds || []);
        setGuestWishlist([]);
      } else {
        const wl = await api('/api/wishlist');
        wishlistIds = new Set((wl.items || []).map(x => x.product_id));
      }
      const addrData = await api('/api/account/addresses');
      addresses = addrData.addresses || [];
    }
  } catch {
    return;
  }

  const flags = config.featureFlags || {};
  const byTier = new Map(products.filter(p => p.tierIndex !== null && p.tierIndex !== undefined).map(p => [p.tierIndex, p]));

  function productByTier(tier) {
    return byTier.get(Number(tier)) || products[Number(tier)] || products[0];
  }

  // 1. Add minimal wishlist heart & rating/details link on product cards without altering card structure
  function enhanceProductCards() {
    const cards = document.querySelectorAll('#products .product');
    cards.forEach((card, idx) => {
      const p = productByTier(idx);
      if (!p) return;
      const photoBtn = card.querySelector('.photo-btn');
      if (flags.wishlist && photoBtn && !photoBtn.querySelector('.addon-wish-btn')) {
        photoBtn.style.position = 'relative';
        const heart = document.createElement('button');
        heart.type = 'button';
        heart.className = 'addon-wish-btn';
        heart.setAttribute('aria-label', `Save ${p.name} to wishlist`);
        heart.setAttribute('aria-pressed', String(wishlistIds.has(p.id)));
        heart.textContent = '♥';
        heart.addEventListener('click', async ev => {
          ev.preventDefault();
          ev.stopPropagation();
          const on = wishlistIds.has(p.id);
          if (user) {
            if (on) await api(`/api/wishlist/${p.id}`, { method: 'DELETE' });
            else await api('/api/wishlist', { method: 'POST', body: { productId: p.id } });
          }
          if (on) wishlistIds.delete(p.id);
          else wishlistIds.add(p.id);
          if (!user) setGuestWishlist([...wishlistIds]);
          heart.setAttribute('aria-pressed', String(!on));
        });
        photoBtn.appendChild(heart);
      }

      if (!card.querySelector('.addon-product-meta')) {
        const meta = document.createElement('div');
        meta.className = 'addon-product-meta';
        const ratingStr = p.rating && p.rating.count ? `${p.rating.avg} ★ (${p.rating.count})` : 'New';
        meta.innerHTML = `<span>${esc(ratingStr)} · ${p.totalStock} in stock</span><a href="/product?id=${p.id}">Details &amp; reviews</a>`;
        const btn = card.querySelector('.btn.outline');
        if (btn) card.insertBefore(meta, btn);
      }
    });
  }
  enhanceProductCards();

  // 2. Add footer links to Wishlist, Orders, Account cleanly using native footer typography
  const shopCol = document.querySelector('footer .footrow > div:nth-child(2)');
  if (shopCol && !shopCol.querySelector('.addon-foot-links')) {
    const marker = document.createElement('span');
    marker.className = 'addon-foot-links';
    marker.hidden = true;
    shopCol.appendChild(marker);
    if (flags.wishlist) {
      const a = document.createElement('a'); a.href = '/wishlist'; a.textContent = 'Wishlist'; shopCol.appendChild(a);
    }
    if (flags.accounts) {
      const o = document.createElement('a'); o.href = '/orders'; o.textContent = 'My orders'; shopCol.appendChild(o);
      const ac = document.createElement('a'); ac.href = '/account'; ac.textContent = user ? 'My account' : 'Sign in / Account'; shopCol.appendChild(ac);
    }
  }

  // 3. Add minimal pincode check & stock status inside #editor (#settings)
  const settingsEl = document.getElementById('settings');
  if (settingsEl && flags.pincodeCheck) {
    const obs = new MutationObserver(() => {
      if (settingsEl.querySelector('.addon-editor-extra')) return;
      const tierSel = settingsEl.querySelector('#tier');
      const tier = tierSel ? Number(tierSel.value) : 0;
      const p = productByTier(tier);
      const box = document.createElement('div');
      box.className = 'addon-box addon-editor-extra';
      box.innerHTML = `
        <div class="addon-row-between" style="margin-bottom:8px">
          <span class="addon-muted" id="edStockText"></span>
          ${p ? `<a class="textbtn" href="/product?id=${p.id}" style="font-size:.88rem">Full details &amp; reviews</a>` : ''}
        </div>
        <div class="addon-row">
          <input id="edPinInput" maxlength="6" placeholder="Check PIN (e.g. 605001)" style="flex:1;padding:8px 10px;font-size:.92rem">
          <button type="button" id="edPinBtn" class="btn dark addon-btn-sm">Check PIN</button>
        </div>
        <div id="edPinMsg" style="margin-top:6px"></div>`;
      settingsEl.appendChild(box);

      function updateEditorStock() {
        if (!p) return;
        const pressed = Array.from(settingsEl.querySelectorAll('[data-prop][aria-pressed="true"]'));
        const sel = {};
        pressed.forEach(b => { sel[b.dataset.prop] = b.dataset.value; });
        const v = p.variants.find(x =>
          (!sel.color || x.color === sel.color) &&
          (!sel.size || x.size === sel.size) &&
          (!sel.fit || x.fit === sel.fit)
        );
        const stockEl = document.getElementById('edStockText');
        if (stockEl && v) {
          stockEl.innerHTML = v.stock > 0
            ? (v.stock <= v.low_stock_threshold ? `<strong style="color:#991b1b">Only ${v.stock} left</strong>` : `In stock (${v.stock})`)
            : `<strong style="color:#991b1b">Out of stock</strong>`;
        }
      }
      updateEditorStock();
      settingsEl.addEventListener('click', () => setTimeout(updateEditorStock, 0));

      document.getElementById('edPinBtn').onclick = async () => {
        const pin = document.getElementById('edPinInput').value.trim();
        const msg = document.getElementById('edPinMsg');
        try {
          const d = await api(`/api/shipping/pincode?pincode=${encodeURIComponent(pin)}`);
          msg.innerHTML = d.serviceable
            ? `<small class="addon-muted">${esc(d.city)}, ${esc(d.state)} · Est. ${d.estimatedDaysStandard}d · COD ${d.codAvailable ? 'Yes' : 'No'}</small>`
            : `<small style="color:#a51526">PIN ${esc(pin)} is currently unserviceable.</small>`;
        } catch (err) {
          msg.innerHTML = `<small style="color:#a51526">${esc(err.message)}</small>`;
        }
      };
    });
    obs.observe(settingsEl, { childList: true });
  }

  // 4. Enhance #cart (#bagContent) with coupons, shipping methods, upsells, and Place Order checkout
  const bagContent = document.getElementById('bagContent');
  if (bagContent) {
    const enhanceBag = async () => {
      if (bagContent.querySelector('.addon-bag-enhanced')) return;
      const bagMain = bagContent.querySelector('.bagmain');
      const bagBottom = bagContent.querySelector('.bagbottom');
      if (!bagMain || !bagBottom) {
        const emptyEl = bagContent.querySelector('.empty');
        if (emptyEl) {
          const marker = document.createElement('div');
          marker.className = 'addon-bag-enhanced';
          marker.style.marginBottom = '16px';
          const confHtml = lastOrderConfirmation
            ? `<div class="addon-alert success" style="margin-bottom:14px;text-align:left">Order <strong>${esc(lastOrderConfirmation.order.order_number)}</strong> placed! Invoice <strong>${esc(lastOrderConfirmation.invoice.invoice_number)}</strong> (${inr(lastOrderConfirmation.order.total_inr)}).<br><a class="inline" href="/api/orders/${lastOrderConfirmation.order.id}/invoice.pdf?orderNumber=${encodeURIComponent(lastOrderConfirmation.order.order_number)}&phone=${encodeURIComponent(lastOrderConfirmation.order.customer_phone)}" target="_blank">Download GST Invoice PDF</a> · <a class="inline" href="/orders">View Orders</a></div>`
            : '';
          marker.innerHTML = `${confHtml}<div class="addon-row" style="justify-content:center;gap:14px">${flags.wishlist ? '<a class="textbtn" href="/wishlist">Wishlist</a>' : ''}${flags.accounts ? '<a class="textbtn" href="/orders">Orders</a>' : ''}${flags.accounts ? `<a class="textbtn" href="/account">${user ? 'Account' : 'Sign in'}</a>` : ''}</div>`;
          emptyEl.prepend(marker);
        }
        return;
      }

      const marker = document.createElement('div');
      marker.className = 'addon-bag-enhanced';
      bagMain.prepend(marker);

      const currentItems = getBag();
      const subtotal = currentItems.reduce((sum, it) => {
        const p = productByTier(it.tier);
        return sum + Number(p?.basePriceInr || 499) * Number(it.qty || 1);
      }, 0);

      // Quick links bar
      marker.innerHTML = `
        <div class="addon-row-between" style="margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--line)">
          <span class="addon-muted">${user ? `Hi, <strong>${esc(user.name)}</strong>` : 'Guest bag'}</span>
          <span class="addon-row" style="gap:12px">
            ${flags.wishlist ? '<a class="textbtn" href="/wishlist" style="font-size:.88rem">Wishlist</a>' : ''}
            ${flags.accounts ? '<a class="textbtn" href="/orders" style="font-size:.88rem">Orders</a>' : ''}
            ${flags.accounts ? `<a class="textbtn" href="/account" style="font-size:.88rem">${user ? 'Account' : 'Sign in'}</a>` : ''}
          </span>
        </div>`;

      // Coupon block
      if (flags.coupons) {
        const couponBox = document.createElement('div');
        couponBox.className = 'addon-box';
        couponBox.innerHTML = `
          <h4>Promo / Coupon Code</h4>
          <div class="addon-row">
            <input id="bagCouponInput" placeholder="Try PONDY10, FLAT100, FREESHIP" value="${esc(appliedCoupon?.coupon?.code || '')}" style="flex:1;padding:8px 10px;font-size:.92rem">
            <button type="button" id="bagCouponBtn" class="btn dark addon-btn-sm">Apply</button>
          </div>
          <div id="bagCouponMsg" style="margin-top:6px">
            ${appliedCoupon ? `<small style="color:#166534">Applied <strong>${esc(appliedCoupon.coupon.code)}</strong>: ${appliedCoupon.freeShipping ? 'Free shipping' : `-${inr(appliedCoupon.discountInr)}`} (<button type="button" id="removeCouponBtn" class="inline" style="font-size:.85rem">remove</button>)</small>` : ''}
          </div>`;
        bagMain.appendChild(couponBox);
        const rem = couponBox.querySelector('#removeCouponBtn');
        if (rem) rem.onclick = () => { appliedCoupon = null; bagContent.querySelector('.addon-bag-enhanced')?.remove(); enhanceBag(); };
        couponBox.querySelector('#bagCouponBtn').onclick = async () => {
          const code = document.getElementById('bagCouponInput').value.trim();
          const msg = document.getElementById('bagCouponMsg');
          try {
            appliedCoupon = await api('/api/coupons/validate', { method: 'POST', body: { code, subtotal } });
            bagContent.querySelector('.addon-bag-enhanced')?.remove();
            enhanceBag();
          } catch (err) {
            appliedCoupon = null;
            msg.innerHTML = `<small style="color:#a51526">${esc(err.message)}</small>`;
          }
        };
      }

      // Upsell / Frequently bought together inside cart
      if (flags.upsells && currentItems.length) {
        const firstP = productByTier(currentItems[0].tier);
        const upsell = products.find(p => p.id !== firstP?.id);
        if (upsell) {
          const upBox = document.createElement('div');
          upBox.className = 'addon-box';
          upBox.innerHTML = `
            <div class="addon-row-between">
              <div><strong>Frequently bought together: ${esc(upsell.name)}</strong><br><small class="addon-muted">${esc(upsell.printLabel)} · From ${inr(upsell.basePriceInr)}</small></div>
              <button type="button" class="btn outline addon-btn-sm" id="cartUpsellAdd">+ Add</button>
            </div>`;
          bagMain.appendChild(upBox);
          upBox.querySelector('#cartUpsellAdd').onclick = () => {
            const next = getBag();
            next.push({
              tier: upsell.tierIndex ?? 0,
              productId: upsell.id,
              qty: 1,
              size: 'M',
              color: upsell.variants?.[0]?.color || 'Black',
              fit: upsell.fits?.[0] || 'Regular',
              position: upsell.positions?.[0] || 'Centre front',
              text: '', art: null, logo: null
            });
            setBag(next);
          };
        }
      }

      // Checkout block inside bag
      if (flags.checkout) {
        const modeSel = document.getElementById('mode');
        const pinInput = document.getElementById('pin');
        const chkBox = document.createElement('div');
        chkBox.className = 'addon-box';
        chkBox.innerHTML = `
          <h4>Direct Order Checkout</h4>
          <div class="addon-stack">
            <input id="chkName" placeholder="Full name" value="${esc(user?.name || '')}">
            <input id="chkPhone" placeholder="Phone (+91...)" value="${esc(user?.phone || '')}">
            <input id="chkEmail" type="email" placeholder="Email (for invoice)" value="${esc(user?.email || '')}">
            <div id="chkAddrWrap" ${modeSel?.value === 'Delivery' ? '' : 'hidden'}>
              ${addresses.length ? `<select id="chkAddrSelect" style="margin-bottom:8px"><option value="">Use saved address…</option>${addresses.map(a => `<option value="${a.id}">${esc(a.label)}: ${esc(a.line1)}, ${esc(a.city)} (${esc(a.pincode)})</option>`).join('')}</select>` : ''}
              <input id="chkLine1" placeholder="Street address" style="margin-bottom:8px">
              <div class="addon-row">
                <input id="chkCity" placeholder="City" style="flex:1">
                <input id="chkState" placeholder="State (e.g. Puducherry)" style="flex:1">
              </div>
              <label class="field" style="margin-top:8px">Shipping Method<select id="chkShipMethod"><option value="standard">Standard Delivery</option><option value="express">Express Delivery</option></select></label>
            </div>
            <label class="field" style="margin-top:0">Payment Method
              <select id="chkPay">
                <option value="cod">Cash on Delivery (COD)</option>
                <option value="whatsapp_confirm">Pay on WhatsApp / UPI Confirm</option>
                <option value="online_mock">Instant Online Pay (Test Adapter)</option>
              </select>
            </label>
            <div id="chkSummary" class="addon-muted"></div>
            <div id="chkResult"></div>
            <button type="button" id="placeOrderBtn" class="btn dark" style="width:100%">Place Order &amp; Generate GST Invoice</button>
          </div>`;
        bagBottom.appendChild(chkBox);

        const addrWrap = document.getElementById('chkAddrWrap');
        const addrSel = document.getElementById('chkAddrSelect');
        if (addrSel) {
          addrSel.onchange = () => {
            const found = addresses.find(a => String(a.id) === addrSel.value);
            if (!found) return;
            document.getElementById('chkLine1').value = found.line1;
            document.getElementById('chkCity').value = found.city;
            document.getElementById('chkState').value = found.state;
            if (pinInput) { pinInput.value = found.pincode; pinInput.dispatchEvent(new Event('input')); }
          };
        }

        async function refreshShippingSummary() {
          const isDel = modeSel?.value === 'Delivery';
          addrWrap.hidden = !isDel;
          const discount = appliedCoupon ? Number(appliedCoupon.discountInr || 0) : 0;
          const subAfter = Math.max(0, subtotal - discount);
          const estTax = Math.round(subAfter * 0.05 * 100) / 100;
          let shipText = 'Pickup ₹0';
          if (isDel && pinInput && /^[1-9]\d{5}$/.test(pinInput.value.trim())) {
            try {
              const q = await api('/api/shipping/quote', {
                method: 'POST',
                body: { pincode: pinInput.value.trim(), subtotalAfterDiscount: subAfter, totalWeightGrams: currentItems.reduce((s, x) => s + 220 * x.qty, 0), freeShippingCoupon: Boolean(appliedCoupon?.freeShipping) }
              });
              const selEl = document.getElementById('chkShipMethod');
              if (q.serviceable && q.methods.length) {
                selEl.innerHTML = q.methods.map(m => `<option value="${m.method}">${esc(m.label)} (${inr(m.rateInr)} · ${m.etaDaysMin}-${m.etaDaysMax}d)</option>`).join('');
                shipText = `${q.methods[0].label}: ${inr(q.methods[0].rateInr)}`;
              } else {
                shipText = 'PIN unserviceable';
              }
            } catch {}
          }
          document.getElementById('chkSummary').innerHTML = `Subtotal ${inr(subtotal)}${discount ? ` − Discount ${inr(discount)}` : ''} + Est. GST (5%) ${inr(estTax)} + ${shipText}`;
        }
        refreshShippingSummary();
        modeSel?.addEventListener('change', refreshShippingSummary);
        pinInput?.addEventListener('input', refreshShippingSummary);

        document.getElementById('placeOrderBtn').onclick = async () => {
          const resBox = document.getElementById('chkResult');
          const isDel = modeSel?.value === 'Delivery';
          try {
            const payload = {
              customerName: document.getElementById('chkName').value.trim(),
              customerPhone: document.getElementById('chkPhone').value.trim(),
              customerEmail: document.getElementById('chkEmail').value.trim(),
              deliveryMode: isDel ? 'Delivery' : 'Pickup in Puducherry',
              shippingMethod: isDel ? document.getElementById('chkShipMethod').value : 'pickup',
              paymentMethod: document.getElementById('chkPay').value,
              couponCode: appliedCoupon?.coupon?.code || '',
              neededBy: document.getElementById('date')?.value || '',
              address: isDel ? {
                line1: document.getElementById('chkLine1').value.trim(),
                city: document.getElementById('chkCity').value.trim(),
                state: document.getElementById('chkState').value.trim(),
                pincode: pinInput?.value.trim() || ''
              } : {},
              items: currentItems.map(it => ({
                tier: it.tier, productId: it.productId, variantId: it.variantId,
                color: it.color, size: it.size, fit: it.fit,
                position: it.position, text: it.text || '', qty: it.qty
              }))
            };
            const created = await api('/api/orders', { method: 'POST', body: payload });
            appliedCoupon = null;
            lastOrderConfirmation = created;
            setBag([]);
          } catch (err) {
            resBox.innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
          }
        };
      }
    };

    const bagObs = new MutationObserver(() => enhanceBag());
    bagObs.observe(bagContent, { childList: true });
    enhanceBag();
  }
});
