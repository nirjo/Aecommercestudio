(function () {
  'use strict';

  const Store = window.AIELStore;
  const Auth = window.AIELAuth;
  const Catalog = window.AIELCatalog;
  const Wishlist = window.AIELWishlist;
  const Coupons = window.AIELCoupons;
  const Shipping = window.AIELShipping;
  const Gst = window.AIELGst;
  const Orders = window.AIELOrders;
  const Reviews = window.AIELReviews;
  const Pdf = window.AIELPdf;

  let appliedCouponCode = '';
  let couponError = '';
  let selectedShippingMethod = 'standard';
  let selectedAddressId = '';
  let selectedPaymentMethod = 'cod';
  let guestEmailInput = '';
  let lastPlacedResult = null;
  let editorPinResult = null;
  let bagOrderError = '';
  let editorMutating = false;
  let bagMutating = false;

  function productForTier(tierIdx) {
    return Catalog.listProducts().find(function (p) { return p.tierIndex === tierIdx; }) || Catalog.listProducts()[tierIdx] || null;
  }

  function injectHeaderAndFooterLinks() {
    const tools = document.querySelector('header .tools');
    if (tools && !document.getElementById('aielWishTool')) {
      const wishLink = document.createElement('a');
      wishLink.id = 'aielWishTool';
      wishLink.className = 'aiel-tool-link';
      wishLink.href = 'wishlist/';
      wishLink.setAttribute('aria-label', 'Open wishlist');
      wishLink.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg><span class="aiel-tool-badge" id="aielWishCount">0</span>`;

      const authWrap = document.createElement('div');
      authWrap.id = 'aielAuthWrap';
      authWrap.className = 'aiel-auth-wrap';
      authWrap.innerHTML = `<a id="aielLoginLink" class="aiel-user-pill" href="/login">Login</a><a id="aielRegisterLink" class="aiel-register-link" href="/register">Register</a>`;

      const bagBtn = document.getElementById('viewCart');
      tools.insertBefore(wishLink, bagBtn);
      tools.insertBefore(authWrap, bagBtn);
    }

    const copyRow = document.querySelector('footer .copyright');
    if (copyRow && !copyRow.querySelector('.aiel-footer-links-row')) {
      copyRow.style.display = 'flex';
      copyRow.style.flexWrap = 'wrap';
      copyRow.style.justifyContent = 'space-between';
      copyRow.style.gap = '12px';
      const links = document.createElement('div');
      links.className = 'aiel-footer-links-row';
      links.style.marginTop = '0';
      links.innerHTML = `<a href="wishlist/">Wishlist</a><span>·</span><a href="/account">Account</a><span>·</span><a href="orders/">Orders</a>`;
      copyRow.appendChild(links);
    }
    syncHeaderBadges();
  }

  let remoteAuthUser = null;

  function renderAuthHeader() {
    const wrap = document.getElementById('aielAuthWrap');
    if (!wrap) return;
    if (!remoteAuthUser) {
      wrap.innerHTML = `<a id="aielLoginLink" class="aiel-user-pill" href="/login">Login</a><a id="aielRegisterLink" class="aiel-register-link" href="/register">Register</a>`;
      return;
    }
    const firstName = Store.escapeHTML(remoteAuthUser.firstName || 'Account');
    const avatarHtml = remoteAuthUser.avatarUrl
      ? `<img class="aiel-avatar-img" src="${Store.escapeHTML(remoteAuthUser.avatarUrl)}" alt="${firstName}" referrerpolicy="no-referrer">`
      : `<span class="aiel-avatar-fallback">${firstName.slice(0, 1).toUpperCase()}</span>`;

    wrap.innerHTML = `
      <div class="aiel-profile-menu">
        <button type="button" id="aielProfileBtn" class="aiel-user-pill" aria-expanded="false" aria-haspopup="menu" aria-controls="aielProfileDropdown">
          ${avatarHtml}<span>${firstName}</span>
        </button>
        <div id="aielProfileDropdown" class="aiel-profile-dropdown" role="menu" hidden>
          <a role="menuitem" href="/account">My Account</a>
          <a role="menuitem" href="/orders">My Orders</a>
          <a role="menuitem" href="/wishlist">My Wishlist</a>
          <a role="menuitem" href="/account#addresses">Saved Addresses</a>
          <button role="menuitem" type="button" id="aielLogoutBtn" class="aiel-logout-item">Logout</button>
        </div>
      </div>`;

    const btn = document.getElementById('aielProfileBtn');
    const dd = document.getElementById('aielProfileDropdown');
    if (btn && dd) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const open = dd.hidden;
        dd.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
      });
    }
    const logoutBtn = document.getElementById('aielLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        logoutBtn.disabled = true;
        logoutBtn.textContent = 'Signing out…';
        try {
          await fetch('/api/auth/logout', { method: 'POST' });
        } finally {
          remoteAuthUser = null;
          renderAuthHeader();
        }
      });
    }
  }

  async function syncSupabaseAuthSession() {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      remoteAuthUser = data && data.authenticated ? data.user : null;
      renderAuthHeader();
    } catch (_) {}
  }

  function syncHeaderBadges() {
    const wishBadge = document.getElementById('aielWishCount');
    if (wishBadge) wishBadge.textContent = String(Wishlist.listWishlist().length);
  }

  function enhanceProductCards() {
    const cards = Array.from(document.querySelectorAll('#products .product'));
    cards.forEach(function (card, idx) {
      const prod = productForTier(idx);
      if (!prod) return;

      const photoBtn = card.querySelector('.photo-btn');
      if (photoBtn && !photoBtn.parentElement.classList.contains('aiel-card-media-wrap')) {
        const wrap = document.createElement('div');
        wrap.className = 'aiel-card-media-wrap';
        photoBtn.parentNode.insertBefore(wrap, photoBtn);
        wrap.appendChild(photoBtn);

        const wishBtn = document.createElement('button');
        wishBtn.type = 'button';
        wishBtn.className = 'aiel-wish-btn';
        wishBtn.dataset.cardWish = prod.id;
        wrap.appendChild(wishBtn);
      }

      if (!card.querySelector('.aiel-card-meta')) {
        const meta = document.createElement('div');
        meta.className = 'aiel-card-meta';
        meta.dataset.cardMeta = prod.id;
        card.appendChild(meta);
      }
    });
    refreshProductCardStates();
  }

  function refreshProductCardStates() {
    document.querySelectorAll('[data-card-wish]').forEach(function (btn) {
      const pid = btn.dataset.cardWish;
      const active = Wishlist.isWishlisted(pid);
      btn.setAttribute('aria-pressed', String(active));
      btn.setAttribute('aria-label', active ? 'Remove from wishlist' : 'Add to wishlist');
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="${active ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9"><path d="M12 20.4s-7.5-4.7-9.2-9A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 9.2 4.8c-1.7 4.3-9.2 9-9.2 9Z"/></svg>`;
    });

    document.querySelectorAll('[data-card-meta]').forEach(function (el) {
      const pid = el.dataset.cardMeta;
      const r = Reviews.getProductRating(pid);
      const stars = r.count ? `★ ${r.average} (${r.count})` : 'No reviews yet';
      el.innerHTML = `<span class="aiel-stars">${stars}</span><a href="product/?id=${encodeURIComponent(pid)}">Details &amp; pincode →</a>`;
    });
    syncHeaderBadges();
  }

  function enhanceEditorSettings() {
    if (editorMutating) return;
    const settingsEl = document.getElementById('settings');
    if (!settingsEl || typeof draft === 'undefined' || !draft) return;
    const prod = productForTier(draft.tier);
    if (!prod) return;

    const stock = Catalog.getStockForSelection(prod.id, draft.fit, draft.color, draft.size);
    const wishActive = Wishlist.isWishlisted(prod.id, { fit: draft.fit, color: draft.color, size: draft.size });
    const pinSig = editorPinResult
      ? [editorPinResult.pincode || '', editorPinResult.error || '', editorPinResult.serviceable, editorPinResult.standardEtaDate || '', editorPinResult.codAvailable].join(':')
      : '';
    const sig = [prod.id, draft.fit, draft.color, draft.size, draft.qty, stock, wishActive, pinSig].join('|');

    const existingBox = document.getElementById('aielEditorAddon');
    if (existingBox && existingBox.parentElement === settingsEl && existingBox.dataset.sig === sig) {
      const addBtn = document.getElementById('add');
      if (addBtn) addBtn.disabled = stock <= 0 || draft.qty > stock;
      return;
    }

    editorMutating = true;
    settingsObserver.disconnect();
    try {
      let box = existingBox;
      if (!box) {
        box = document.createElement('div');
        box.id = 'aielEditorAddon';
        box.className = 'aiel-addon-box';
        settingsEl.appendChild(box);
      } else if (box.parentElement !== settingsEl) {
        settingsEl.appendChild(box);
      }

      const stockBadge = stock <= 0
        ? '<span class="aiel-stock-pill out">Out of stock for this variant</span>'
        : stock <= 5
          ? `<span class="aiel-stock-pill low">Only ${stock} left</span>`
          : `<span class="aiel-stock-pill">In stock (${stock} left)</span>`;

      const addBtn = document.getElementById('add');
      if (addBtn) {
        addBtn.disabled = stock <= 0 || draft.qty > stock;
      }

      const pinHtml = editorPinResult
        ? (editorPinResult.error
            ? `<div class="aiel-inline-msg err">${Store.escapeHTML(editorPinResult.error)}</div>`
            : !editorPinResult.serviceable
              ? `<div class="aiel-inline-msg err">PIN ${Store.escapeHTML(editorPinResult.pincode)} is unserviceable.</div>`
              : `<div class="aiel-inline-msg ok">${Store.escapeHTML(editorPinResult.city)} · Std ${Store.escapeHTML(editorPinResult.standardEtaDate)} · ${editorPinResult.codAvailable ? 'COD available' : 'Prepaid only'}</div>`)
        : '';

      box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        ${stockBadge}
        <button type="button" class="textbtn" id="aielEdWish">${wishActive ? 'Saved in wishlist ♥' : 'Save to wishlist ♡'}</button>
      </div>
      <div style="margin-top:12px">
        <div class="aiel-addon-row">
          <input id="aielEdPin" maxlength="6" inputmode="numeric" placeholder="Check delivery PIN (e.g. 605001)" value="${editorPinResult && editorPinResult.pincode ? Store.escapeHTML(editorPinResult.pincode) : ''}">
          <button type="button" class="btn outline" style="min-height:42px;padding:6px 14px" id="aielEdPinBtn">Check</button>
        </div>
        ${pinHtml}
      </div>
      <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;font-size:.88rem">
        <span style="color:var(--grey)">HSN ${Store.escapeHTML(prod.hsnCode)} · ${prod.gstRate}% GST extra</span>
        <a class="textbtn" href="product/?id=${encodeURIComponent(prod.id)}&fit=${encodeURIComponent(draft.fit)}&color=${encodeURIComponent(draft.color)}&size=${encodeURIComponent(draft.size)}">Full product page &amp; reviews</a>
      </div>`;
      box.dataset.sig = sig;
    } finally {
      settingsObserver.observe(settingsEl, { childList: true });
      editorMutating = false;
    }
  }

  function enhanceBagModal() {
    if (bagMutating) return;
    const bagContent = document.getElementById('bagContent');
    if (!bagContent) return;

    bagMutating = true;
    bagObserver.disconnect();
    try {
      if (lastPlacedResult && (!items || !items.length)) {
        const ord = lastPlacedResult.order;
        const inv = lastPlacedResult.invoice;
        if (!document.getElementById('aielOrderReceipt')) {
          const card = document.createElement('div');
          card.id = 'aielOrderReceipt';
          card.className = 'aiel-card soft';
          card.style.margin = '18px 25px 0';
          card.innerHTML = `
          <h4 style="margin:0 0 6px">Order Confirmed: ${Store.escapeHTML(ord.orderNumber)}</h4>
          <p style="font-size:.9rem;margin:0 0 12px">GST Invoice <strong>${Store.escapeHTML(inv.invoiceNumber)}</strong> generated · Total ${Store.formatINR(ord.totalAmount)}</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="btn dark" style="min-height:40px;padding:6px 14px;font-size:.86rem" id="aielDlLastInv">Download GST PDF</button>
            <a class="btn outline" style="min-height:40px;padding:6px 14px;font-size:.86rem" href="orders/">Track in Orders</a>
          </div>`;
          bagContent.prepend(card);
        }
        return;
      }

      const bagMain = bagContent.querySelector('.bagmain');
      const bagBottom = bagContent.querySelector('.bagbottom');
      if (!bagMain || !bagBottom || typeof items === 'undefined' || !items.length) return;
      const session = Auth.getSession();
      const addresses = session ? Auth.listAddresses(session.id) : [];
      if (!selectedAddressId && addresses.length) {
        const def = addresses.find(function (a) { return a.isDefault; }) || addresses[0];
        selectedAddressId = def.id;
      }

      const lineSpecs = items.map(function (it) {
        const prod = productForTier(it.tier);
        const variant = prod ? Catalog.getVariant(prod.id, it.fit, it.color, it.size) : null;
        return {
          productId: prod ? prod.id : 'essential',
          productName: prod ? prod.name : 'Tee',
          unitPrice: prod ? Catalog.getEffectivePrice(prod, variant) : plans[it.tier].cost,
          qty: it.qty,
          gstRate: prod ? prod.gstRate : 5,
          weightGrams: prod ? prod.weightGrams : 220
        };
      });

      const subtotal = lineSpecs.reduce(function (s, i) { return s + i.unitPrice * i.qty; }, 0);
      const totalWeight = lineSpecs.reduce(function (s, i) { return s + i.weightGrams * i.qty; }, 0);

      let couponResult = null;
      if (appliedCouponCode) {
        const chk = Coupons.validateCoupon(appliedCouponCode, subtotal, 0, guestEmailInput);
        if (chk.valid) {
          couponResult = chk;
          couponError = '';
        } else {
          couponResult = null;
          couponError = chk.error;
        }
      }

      const modeEl = document.getElementById('mode');
      const fulfillmentMode = modeEl && modeEl.value === 'Pickup in Puducherry' ? 'pickup' : 'delivery';
      const activeAddr = addresses.find(function (a) { return a.id === selectedAddressId; }) || null;
      const effectivePin = (typeof pin === 'string' && /^[1-9]\d{5}$/.test(pin))
        ? pin
        : (activeAddr ? activeAddr.pincode : '');

      if (effectivePin && document.getElementById('pin') && !document.getElementById('pin').value) {
        document.getElementById('pin').value = effectivePin;
        if (typeof pin !== 'undefined') pin = effectivePin;
      }

      const shipQuote = Shipping.calculateShippingOptions({
        subtotal: subtotal,
        weightGrams: totalWeight,
        fulfillmentMode: fulfillmentMode,
        pincode: effectivePin,
        freeShippingCoupon: Boolean(couponResult && couponResult.freeShipping)
      });

      const chosenShip = shipQuote.options.find(function (o) { return o.method === selectedShippingMethod; }) || shipQuote.options[0];
      if (chosenShip) selectedShippingMethod = chosenShip.method;

      const db = Store.load();
      const buyerStateCode = fulfillmentMode === 'pickup'
        ? db.settings.sellerStateCode
        : ((activeAddr && activeAddr.stateCode) || (shipQuote.pincodeInfo && shipQuote.pincodeInfo.stateCode) || db.settings.sellerStateCode);

      const tax = Gst.computeTaxSplit({
        items: lineSpecs,
        discountAmount: couponResult ? couponResult.discountAmount : 0,
        shippingAmount: chosenShip ? chosenShip.rate : 0,
        sellerStateCode: db.settings.sellerStateCode,
        buyerStateCode: buyerStateCode
      });

      // 1. Saved address selector + Shipping method + Coupon UI inside .bagmain
      let addonMain = document.getElementById('aielBagMainAddon');
      if (!addonMain) {
        addonMain = document.createElement('div');
        addonMain.id = 'aielBagMainAddon';
        bagMain.appendChild(addonMain);
      }

      const itemIds = lineSpecs.map(function (l) { return l.productId; });
      const fbt = Catalog.getFrequentlyBoughtTogether(itemIds, itemIds, 2);
      const upsellList = fbt.length ? fbt : Catalog.getRelatedProducts(itemIds[0], 2);

      addonMain.innerHTML = `
        ${session && fulfillmentMode === 'delivery' && addresses.length ? `
          <div class="aiel-addon-box">
            <label class="field" for="aielSavedAddr">Saved address</label>
            <select id="aielSavedAddr">
              <option value="">Use PIN entered above</option>
              ${addresses.map(function (a) {
                return `<option value="${Store.escapeHTML(a.id)}" ${selectedAddressId === a.id ? 'selected' : ''}>${Store.escapeHTML(a.label)} — ${Store.escapeHTML(a.city)} (${a.pincode})</option>`;
              }).join('')}
            </select>
          </div>` : ''}

        ${!session ? `
          <div class="aiel-addon-box">
            <label class="field" for="aielGuestEmail">Email for order &amp; GST invoice <span class="legendnote">Optional for WhatsApp</span></label>
            <input id="aielGuestEmail" type="email" placeholder="you@example.com" value="${Store.escapeHTML(guestEmailInput)}">
          </div>` : ''}

        ${fulfillmentMode === 'delivery' ? `
          <div class="aiel-addon-box">
            <label class="field" for="aielShipMethod">Shipping method</label>
            ${!shipQuote.serviceable
              ? `<p class="aiel-inline-msg err">Delivery is unavailable for PIN ${Store.escapeHTML(effectivePin)}.</p>`
              : `<select id="aielShipMethod">${shipQuote.options.map(function (o) {
                  return `<option value="${Store.escapeHTML(o.method)}" ${selectedShippingMethod === o.method ? 'selected' : ''}>${Store.escapeHTML(o.name)} — ${o.rate === 0 ? 'FREE' : Store.formatINR(o.rate)} · ${Store.escapeHTML(o.etaLabel)}</option>`;
                }).join('')}</select>
                <span class="hint">${shipQuote.codAvailable ? 'Cash on Delivery available for this PIN.' : 'COD unavailable for this PIN — studio confirmation only.'} Free standard shipping above ${Store.formatINR(db.settings.freeShippingThreshold)}.</span>`}
          </div>` : ''}

        <div class="aiel-addon-box">
          <label class="field" for="aielCouponInput">Promo coupon <span class="legendnote">WELCOME10 · FLAT100 · FREESHIP</span></label>
          <div class="aiel-addon-row">
            <input id="aielCouponInput" placeholder="Enter coupon code" value="${Store.escapeHTML(appliedCouponCode)}">
            <button type="button" class="btn dark" style="min-height:44px;padding:8px 16px" id="aielApplyCouponBtn">Apply</button>
            ${appliedCouponCode ? '<button type="button" class="removeArt" id="aielClearCouponBtn">Clear</button>' : ''}
          </div>
          ${couponError ? `<div class="aiel-inline-msg err">${Store.escapeHTML(couponError)}</div>` : ''}
          ${couponResult ? `<div class="aiel-inline-msg ok">Applied ${Store.escapeHTML(couponResult.code)}: ${couponResult.freeShipping ? 'Free shipping unlocked!' : 'Saved ' + Store.formatINR(couponResult.discountAmount)}</div>` : ''}
        </div>

        ${upsellList.length ? `
          <div class="aiel-fbt-strip">
            <h4>Frequently bought together</h4>
            <div class="aiel-fbt-grid">${upsellList.map(function (u) {
              return `<div class="aiel-mini-card">
                <div class="line"><strong>${Store.escapeHTML(u.name)}</strong><b>${Store.formatINR(u.cost)}</b></div>
                <small>${Store.escapeHTML(u.print)} · ${Store.escapeHTML(u.weight)}</small>
                <button type="button" class="btn outline" data-bag-upsell="${Store.escapeHTML(u.id)}">+ Add M (${Store.escapeHTML(u.palette[0])})</button>
              </div>`;
            }).join('')}</div>
          </div>` : ''}`;

      // 2. GST breakdown + Place Order inside .bagbottom while keeping WhatsApp button intact
      let addonBottom = document.getElementById('aielBagBottomAddon');
      if (!addonBottom) {
        addonBottom = document.createElement('div');
        addonBottom.id = 'aielBagBottomAddon';
        bagBottom.prepend(addonBottom);
      }

      const taxRow = tax.igstTotal > 0
        ? `<div class="line"><span>IGST (Inter-state)</span><span>${Store.formatINR(tax.igstTotal)}</span></div>`
        : `<div class="line"><span>CGST + SGST (Intra-state)</span><span>${Store.formatINR(tax.cgstTotal + tax.sgstTotal)}</span></div>`;

      addonBottom.innerHTML = `
        <div class="aiel-bag-summary-rows">
          ${tax.discountAmount > 0 ? `<div class="line" style="color:#165e2e"><span>Coupon (${Store.escapeHTML(appliedCouponCode)})</span><span>−${Store.formatINR(tax.discountAmount)}</span></div>` : ''}
          ${taxRow}
          <div class="line"><span>Shipping (${Store.escapeHTML(chosenShip ? chosenShip.name : 'Pickup')})</span><span>${tax.shippingAmount === 0 ? 'FREE' : Store.formatINR(tax.shippingAmount)}</span></div>
          <div class="line" style="border-top:1px solid var(--line);padding-top:6px;font-weight:700"><span>Grand Total (incl. GST)</span><strong>${Store.formatINR(tax.grandTotal)}</strong></div>
        </div>
        <div style="margin-bottom:10px">
          <select id="aielPayMethod" aria-label="Order payment preference" style="padding:8px 34px 8px 10px;font-size:.9rem">
            <option value="cod" ${selectedPaymentMethod === 'cod' ? 'selected' : ''} ${!shipQuote.codAvailable && fulfillmentMode === 'delivery' ? 'disabled' : ''}>Cash on Delivery (COD)</option>
            <option value="whatsapp_confirm" ${selectedPaymentMethod === 'whatsapp_confirm' ? 'selected' : ''}>Confirm &amp; Pay on Studio Mockup Approval</option>
          </select>
        </div>
        <a class="btn lime" href="/checkout" style="margin-top:0;margin-bottom:8px">Pay Online via Razorpay / Checkout</a>
        <a class="btn outline" href="https://razorpay.me/@aielenterprises" target="_blank" rel="noopener noreferrer" style="margin-top:0;margin-bottom:8px">Quick Pay via Razorpay.me (@aielenterprises)</a>
        <button type="button" class="btn dark" id="aielPlaceOrderBtn" style="margin-top:0;margin-bottom:10px">Place Order &amp; Generate GST Invoice</button>
        ${bagOrderError ? `<div class="aiel-inline-msg err" style="margin-bottom:8px">${Store.escapeHTML(bagOrderError)}</div>` : ''}`;
    } finally {
      bagObserver.observe(bagContent, { childList: true });
      bagMutating = false;
    }
  }

  // Intercept #add click in capture phase to prevent overselling
  document.addEventListener('click', function (e) {
    if (e.target.closest('#add') && typeof draft !== 'undefined' && draft) {
      const prod = productForTier(draft.tier);
      if (prod) {
        const stock = Catalog.getStockForSelection(prod.id, draft.fit, draft.color, draft.size);
        if (stock < draft.qty) {
          e.stopImmediatePropagation();
          e.preventDefault();
          const errEl = document.getElementById('uploadError');
          if (errEl) errEl.textContent = stock <= 0 ? 'This variant is currently out of stock.' : `Only ${stock} available in stock.`;
          return;
        }
      }
    }

    const cardWish = e.target.closest('[data-card-wish]');
    if (cardWish) {
      e.preventDefault();
      e.stopPropagation();
      Wishlist.toggleWishlist(cardWish.dataset.cardWish);
      refreshProductCardStates();
      return;
    }

    if (e.target.id === 'aielEdWish' && typeof draft !== 'undefined' && draft) {
      const prod = productForTier(draft.tier);
      if (prod) {
        Wishlist.toggleWishlist(prod.id, { fit: draft.fit, color: draft.color, size: draft.size });
        enhanceEditorSettings();
        refreshProductCardStates();
      }
      return;
    }

    if (e.target.id === 'aielEdPinBtn' && typeof draft !== 'undefined' && draft) {
      const prod = productForTier(draft.tier);
      const val = document.getElementById('aielEdPin').value.trim();
      try {
        editorPinResult = Shipping.checkPincode(val, (prod ? prod.weightGrams : 220) * draft.qty);
      } catch (err) {
        editorPinResult = { pincode: val, error: err.message };
      }
      enhanceEditorSettings();
      return;
    }

    if (e.target.id === 'aielApplyCouponBtn') {
      const inp = document.getElementById('aielCouponInput');
      appliedCouponCode = (inp && inp.value.trim().toUpperCase()) || '';
      couponError = '';
      enhanceBagModal();
      return;
    }

    if (e.target.id === 'aielClearCouponBtn') {
      appliedCouponCode = '';
      couponError = '';
      enhanceBagModal();
      return;
    }

    const upsellBtn = e.target.closest('[data-bag-upsell]');
    if (upsellBtn) {
      const prod = Catalog.getProduct(upsellBtn.dataset.bagUpsell);
      if (prod) {
        const fit = prod.fits[0];
        const color = prod.palette[0];
        const stock = Catalog.getStockForSelection(prod.id, fit, color, 'M');
        if (stock <= 0) {
          bagOrderError = `${prod.name} (M, ${color}) is currently out of stock.`;
          enhanceBagModal();
          return;
        }
        items.push({
          tier: Number.isInteger(prod.tierIndex) ? prod.tierIndex : 0,
          qty: 1,
          size: 'M',
          color: color,
          fit: fit,
          position: prod.pos[0],
          text: '',
          art: null,
          logo: null
        });
        bagOrderError = '';
        save();
        renderBag();
      }
      return;
    }

    if (e.target.id === 'aielPlaceOrderBtn') {
      bagOrderError = '';
      try {
        const session = Auth.getSession();
        const addresses = session ? Auth.listAddresses(session.id) : [];
        const addr = addresses.find(function (a) { return a.id === selectedAddressId; }) || null;
        const modeEl = document.getElementById('mode');
        const fulfillmentMode = modeEl && modeEl.value === 'Pickup in Puducherry' ? 'pickup' : 'delivery';
        const pinInputEl = document.getElementById('pin');
        const effectivePin = (pinInputEl && pinInputEl.value.trim()) || (addr && addr.pincode) || '';
        const dateEl = document.getElementById('date');

        const result = Orders.placeOrder({
          items: items.map(function (it) {
            const p = productForTier(it.tier);
            return Object.assign({}, it, { productId: p ? p.id : 'essential' });
          }),
          fulfillmentMode: fulfillmentMode,
          shippingMethod: selectedShippingMethod,
          addressId: addr ? addr.id : '',
          pincode: effectivePin,
          stateCode: addr ? addr.stateCode : undefined,
          recipientName: addr ? addr.recipientName : (session ? session.name : 'Customer'),
          phone: addr ? addr.phone : (session ? session.phone : ''),
          guestEmail: guestEmailInput,
          couponCode: appliedCouponCode,
          paymentMethod: selectedPaymentMethod,
          requestedDate: dateEl ? dateEl.value : ''
        });

        lastPlacedResult = result;
        appliedCouponCode = '';
        couponError = '';
        items.length = 0;
        save();
        renderBag();
        enhanceBagModal();
      } catch (err) {
        bagOrderError = err.message;
        enhanceBagModal();
      }
      return;
    }

    if (e.target.id === 'aielDlLastInv' && lastPlacedResult) {
      Pdf.downloadInvoicePdf(lastPlacedResult.invoice, lastPlacedResult.order);
    }
  }, true);

  document.addEventListener('change', function (e) {
    if (e.target.id === 'aielSavedAddr') {
      selectedAddressId = e.target.value;
      const session = Auth.getSession();
      const addr = session ? Auth.listAddresses(session.id).find(function (a) { return a.id === selectedAddressId; }) : null;
      if (addr && document.getElementById('pin')) {
        document.getElementById('pin').value = addr.pincode;
        if (typeof pin !== 'undefined') pin = addr.pincode;
      }
      enhanceBagModal();
    } else if (e.target.id === 'aielShipMethod') {
      selectedShippingMethod = e.target.value;
      enhanceBagModal();
    } else if (e.target.id === 'aielPayMethod') {
      selectedPaymentMethod = e.target.value;
    } else if (e.target.id === 'mode' || e.target.id === 'pin') {
      setTimeout(enhanceBagModal, 0);
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'aielGuestEmail') guestEmailInput = e.target.value.trim();
  });

  const settingsObserver = new MutationObserver(enhanceEditorSettings);
  const bagObserver = new MutationObserver(enhanceBagModal);

  async function syncPublishedCms() {
    try {
      const res = await fetch('/api/storefront/bootstrap', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.sections?.announcement_bar?.text) {
        const notice = document.querySelector('.notice');
        if (notice) {
          notice.style.display = data.sections.announcement_bar.enabled === false ? 'none' : '';
          const parts = String(data.sections.announcement_bar.text).split('·');
          if (parts.length >= 2) {
            notice.innerHTML = `<svg class="icon"><use href="#i-spark"/></svg> ${Store.escapeHTML(parts[0].trim())} <span>·</span> ${Store.escapeHTML(parts.slice(1).join('·').trim())} <svg class="icon"><use href="#i-spark"/></svg>`;
          }
        }
      }
      if (Array.isArray(data.packages) && data.packages.length) {
        const cards = document.querySelectorAll('#products .product');
        data.packages.forEach(function (pkg, idx) {
          const card = cards[idx];
          if (!card) return;
          const b = card.querySelector('.line > b');
          if (b && pkg.starting_price) {
            b.innerHTML = `<small>From</small> ${Store.formatINR(pkg.starting_price)}`;
          }
        });
      }
    } catch (_) {}
  }

  document.addEventListener('DOMContentLoaded', function () {
    injectHeaderAndFooterLinks();
    enhanceProductCards();
    syncPublishedCms();
    syncSupabaseAuthSession();
    document.addEventListener('click', function (e) {
      const dd = document.getElementById('aielProfileDropdown');
      const btn = document.getElementById('aielProfileBtn');
      if (dd && !dd.hidden && !e.target.closest('.aiel-profile-menu')) {
        dd.hidden = true;
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        const dd = document.getElementById('aielProfileDropdown');
        const btn = document.getElementById('aielProfileBtn');
        if (dd && !dd.hidden) {
          dd.hidden = true;
          if (btn) btn.setAttribute('aria-expanded', 'false');
        }
      }
    });
    const settingsEl = document.getElementById('settings');
    if (settingsEl) {
      settingsObserver.observe(settingsEl, { childList: true });
      const editorEl = document.getElementById('editor');
      if (editorEl) {
        editorEl.addEventListener('click', function (ev) {
          if (ev.target.closest('[data-prop], [data-qty], [data-remove]')) {
            setTimeout(enhanceEditorSettings, 0);
          }
        });
      }
    }
    const bagContent = document.getElementById('bagContent');
    if (bagContent) {
      bagObserver.observe(bagContent, { childList: true });
    }
    window.addEventListener('aiel:wishlist-changed', refreshProductCardStates);
  });
})();
