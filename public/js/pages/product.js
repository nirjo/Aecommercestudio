(function () {
  'use strict';

  const Store = window.AIELStore;
  const Auth = window.AIELAuth;
  const Catalog = window.AIELCatalog;
  const Wishlist = window.AIELWishlist;
  const Shipping = window.AIELShipping;
  const Reviews = window.AIELReviews;

  const params = new URLSearchParams(window.location.search);
  let product = null;
  let selection = { fit: '', color: '', size: 'M', position: '', qty: 1, text: '' };
  let pinResult = null;
  let statusMsg = { text: '', kind: '' };

  function initSelection() {
    const idParam = params.get('id') || params.get('tier') || 'essential';
    product = Catalog.getProduct(idParam) || Catalog.listProducts()[0];
    if (!product) return;
    const session = Auth.getSession();
    const prefFit = session && session.preferences && session.preferences.defaultFit;
    const prefSize = session && session.preferences && session.preferences.defaultSize;
    selection.fit = product.fits.includes(params.get('fit'))
      ? params.get('fit')
      : (product.fits.includes(prefFit) ? prefFit : product.fits[0]);
    selection.color = product.palette.includes(params.get('color')) ? params.get('color') : product.palette[0];
    selection.size = Store.SIZES.includes(params.get('size'))
      ? params.get('size')
      : (Store.SIZES.includes(prefSize) ? prefSize : 'M');
    selection.position = product.pos[0];
  }

  function addToBag(prod, sel) {
    const variant = Catalog.getVariant(prod.id, sel.fit, sel.color, sel.size);
    const stock = variant ? variant.stockQty : 0;
    if (stock < sel.qty) {
      throw new Error(stock <= 0 ? 'Selected variant is currently out of stock.' : `Only ${stock} units available in stock.`);
    }
    let bag = [];
    try {
      const parsed = JSON.parse(localStorage.getItem('aiel-bag-v1') || '[]');
      if (Array.isArray(parsed)) bag = parsed;
    } catch (_) {}

    const tierIdx = Number.isInteger(prod.tierIndex) ? prod.tierIndex : 0;
    bag.push({
      tier: tierIdx,
      productId: prod.id,
      qty: sel.qty,
      size: sel.size,
      color: sel.color,
      fit: sel.fit,
      position: sel.position,
      text: String(sel.text || '').trim(),
      art: null,
      logo: null
    });
    localStorage.setItem('aiel-bag-v1', JSON.stringify(bag));
    window.AIELShell.renderSubpageChrome('product');
  }

  function renderMiniCard(p) {
    const rating = Reviews.getProductRating(p.id);
    const pic = p.picClass || 'pic1';
    return `<article class="product aiel-card" style="padding:14px">
      <a class="photo-btn" href="?id=${encodeURIComponent(p.id)}">
        <span class="productshot ${pic}" role="img" aria-label="${Store.escapeHTML(p.sample)}"></span>
        <span class="tag">${Store.escapeHTML(p.print)}</span>
      </a>
      <div class="line"><h3>${Store.escapeHTML(p.name)}</h3><b>${Store.formatINR(p.cost)}</b></div>
      <p>${Store.escapeHTML(p.description)}</p>
      <div class="aiel-card-meta">
        <span class="aiel-stars">${rating.count ? `★ ${rating.average} (${rating.count})` : 'No reviews yet'}</span>
        <a href="?id=${encodeURIComponent(p.id)}">View tee</a>
      </div>
    </article>`;
  }

  function render() {
    window.AIELShell.renderSubpageChrome('product');
    const main = document.getElementById('productMain');
    if (!product) {
      main.innerHTML = '<div class="aiel-card"><h2>Product not found</h2><a class="btn dark" href="../index.html#shop">Back to shop</a></div>';
      return;
    }

    const variant = Catalog.getVariant(product.id, selection.fit, selection.color, selection.size);
    const stock = variant ? Number(variant.stockQty || 0) : 0;
    const unitPrice = Catalog.getEffectivePrice(product, variant);
    const wishActive = Wishlist.isWishlisted(product.id, selection);
    const ratingInfo = Reviews.getProductRating(product.id);
    const session = Auth.getSession();
    const eligibleOrders = session ? Reviews.getEligibleOrdersForReview(session.id, product.id) : [];

    const stockBadge = stock <= 0
      ? '<span class="aiel-stock-pill out">Out of stock for this variant</span>'
      : stock <= (variant.lowStockThreshold || 5)
        ? `<span class="aiel-stock-pill low">Low stock: only ${stock} left</span>`
        : `<span class="aiel-stock-pill">In stock (${stock} available)</span>`;

    const related = Catalog.getRelatedProducts(product.id, 3);
    const fbt = Catalog.getFrequentlyBoughtTogether([product.id], [product.id], 2);

    const reviewsHtml = ratingInfo.reviews.length
      ? ratingInfo.reviews.map(function (r) {
          return `<div class="aiel-card" style="padding:14px">
            <div style="display:flex;justify-content:space-between;gap:10px">
              <strong>${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} ${Store.escapeHTML(r.title || 'Verified order')}</strong>
              <small style="color:var(--grey)">${new Date(r.createdAt).toLocaleDateString('en-IN')}</small>
            </div>
            <p style="margin:6px 0">${Store.escapeHTML(r.body)}</p>
            <small style="color:var(--grey)">By ${Store.escapeHTML(r.userName)} · Verified buyer</small>
          </div>`;
        }).join('')
      : '<p style="color:var(--grey)">No approved customer reviews yet.</p>';

    const reviewFormHtml = session
      ? (eligibleOrders.length
          ? `<form id="reviewForm" class="aiel-card soft aiel-stack" style="margin-top:16px">
              <h4>Write a review (Delivered order #${Store.escapeHTML(eligibleOrders[0].orderNumber)})</h4>
              <div class="aiel-grid-2">
                <div class="aiel-field-group"><label for="revRating">Rating</label><select id="revRating"><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Average</option><option value="2">2 — Fair</option><option value="1">1 — Poor</option></select></div>
                <div class="aiel-field-group"><label for="revTitle">Headline</label><input id="revTitle" placeholder="Short summary" maxlength="80"></div>
              </div>
              <div class="aiel-field-group"><label for="revBody">Review</label><textarea id="revBody" rows="3" required placeholder="Share print quality, fit, and fabric feel"></textarea></div>
              <button class="btn dark" type="submit" style="align-self:flex-start">Submit review</button>
              <div id="revMsg" class="aiel-inline-msg"></div>
            </form>`
          : '<p class="hint">Verified reviews unlock after an order containing this package is marked delivered.</p>')
      : '<p class="hint"><a href="../account/" style="text-decoration:underline;font-weight:700">Sign in</a> after delivery to leave a verified review.</p>';

    const pinHtml = pinResult
      ? (pinResult.error
          ? `<p class="aiel-inline-msg err">${Store.escapeHTML(pinResult.error)}</p>`
          : !pinResult.serviceable
            ? `<p class="aiel-inline-msg err">PIN ${Store.escapeHTML(pinResult.pincode)} is currently not serviceable.</p>`
            : `<p class="aiel-inline-msg ok">${Store.escapeHTML(pinResult.city)}, ${Store.escapeHTML(pinResult.state)} (${Store.escapeHTML(pinResult.zone)} zone) · Standard by ${Store.escapeHTML(pinResult.standardEtaDate)} · Express by ${Store.escapeHTML(pinResult.expressEtaDate)} · ${pinResult.codAvailable ? 'COD available' : 'Prepaid / Studio confirm only (no COD)'}</p>`)
      : '<p class="hint">Try Puducherry 605001, Chennai 600001, Bengaluru 560001, or Imphal 795001.</p>';

    main.innerHTML = `
      <div style="margin-bottom:16px"><a href="../index.html#shop" class="textbtn">← Back to all packages</a></div>
      <div class="aiel-grid-product">
        <div class="aiel-card" style="padding:14px">
          <div class="aiel-card-media-wrap">
            <div class="photo-btn" style="cursor:default">
              <span class="productshot ${product.picClass || 'pic1'}" role="img" aria-label="${Store.escapeHTML(product.sample)}"></span>
              <span class="tag">${Store.escapeHTML(product.print)}</span>
            </div>
            <button type="button" class="aiel-wish-btn" id="prodWishBtn" aria-pressed="${wishActive}" aria-label="${wishActive ? 'Remove from wishlist' : 'Save to wishlist'}">
              <svg class="icon" viewBox="0 0 24 24" fill="${wishActive ? 'currentColor' : 'none'}"><use href="#i-heart"/></svg>
            </button>
          </div>
          <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;gap:10px">
            <span class="aiel-stars">${ratingInfo.count ? `★ ${ratingInfo.average} (${ratingInfo.count} review${ratingInfo.count > 1 ? 's' : ''})` : 'New package'}</span>
            <span class="aiel-badge">HSN ${Store.escapeHTML(product.hsnCode)} · ${product.gstRate}% GST extra</span>
          </div>
        </div>

        <div class="aiel-stack">
          <div>
            <span class="aiel-badge lime">${Store.escapeHTML(product.category)}</span>
            <h1 style="font-size:clamp(2.2rem,4vw,3.4rem);margin-top:10px">${Store.escapeHTML(product.name)}</h1>
            <p style="font-size:1.35rem;font-weight:700;margin-top:8px">${Store.formatINR(unitPrice)} <small style="font-weight:400;color:var(--grey);font-size:.92rem">+ ${product.gstRate}% GST &amp; delivery</small></p>
            <p style="margin-top:10px">${Store.escapeHTML(product.description)} ${Store.escapeHTML(product.weight)} cotton · Print area ${Store.escapeHTML(product.cm)}.</p>
          </div>

          <div>${stockBadge}</div>

          ${product.fits.length > 1 ? `<div><span class="field">Fit</span><div class="picks">${product.fits.map(function (f) {
            return `<button type="button" data-pick-fit="${Store.escapeHTML(f)}" aria-pressed="${selection.fit === f}">${Store.escapeHTML(f)}</button>`;
          }).join('')}</div></div>` : ''}

          <div><span class="field">Colour <span class="legendnote">${Store.escapeHTML(selection.color)}</span></span>
            <div class="swatches">${product.palette.map(function (c) {
              return `<button type="button" data-pick-color="${Store.escapeHTML(c)}" aria-label="${Store.escapeHTML(c)}" title="${Store.escapeHTML(c)}" aria-pressed="${selection.color === c}" style="background:${Store.COLORS[c] || '#ccc'}"></button>`;
            }).join('')}</div>
          </div>

          <div><span class="field">Size</span><div class="picks">${Store.SIZES.map(function (s) {
            const st = Catalog.getStockForSelection(product.id, selection.fit, selection.color, s);
            return `<button type="button" data-pick-size="${s}" aria-pressed="${selection.size === s}" title="${st} in stock">${s}${st <= 0 ? ' (0)' : ''}</button>`;
          }).join('')}</div></div>

          ${product.pos.length > 1 ? `<div><span class="field">Print position</span><div class="picks">${product.pos.map(function (pos) {
            return `<button type="button" data-pick-pos="${Store.escapeHTML(pos)}" aria-pressed="${selection.position === pos}">${Store.escapeHTML(pos)}</button>`;
          }).join('')}</div></div>` : ''}

          <div class="aiel-grid-2">
            <div class="aiel-field-group">
              <label for="prodText">Print text (optional)</label>
              <input id="prodText" maxlength="48" value="${Store.escapeHTML(selection.text)}" placeholder="Name, date or phrase">
            </div>
            <div class="aiel-field-group">
              <label>Quantity</label>
              <div class="qty" style="width:fit-content">
                <button type="button" data-qty-step="-1" ${selection.qty <= 1 ? 'disabled' : ''} aria-label="Decrease quantity"><svg class="icon"><use href="#i-minus"/></svg></button>
                <output>${selection.qty}</output>
                <button type="button" data-qty-step="1" ${selection.qty >= Math.max(1, stock) ? 'disabled' : ''} aria-label="Increase quantity"><svg class="icon"><use href="#i-plus"/></svg></button>
              </div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:10px">
            <button type="button" class="btn lime" id="prodAddBtn" ${stock <= 0 ? 'disabled' : ''}>${stock <= 0 ? 'Out of stock' : 'Add to bag'}</button>
            <a class="btn outline" href="../index.html#shop">Open live mockup customizer</a>
          </div>
          ${statusMsg.text ? `<div class="aiel-inline-msg ${statusMsg.kind}">${Store.escapeHTML(statusMsg.text)} ${statusMsg.kind === 'ok' ? '<a href="../index.html#shop" style="text-decoration:underline;margin-left:8px">Open storefront bag</a>' : ''}</div>` : ''}

          <div class="aiel-card soft">
            <strong style="display:block;margin-bottom:8px">Check delivery &amp; COD by PIN code</strong>
            <form id="pinCheckForm" class="aiel-addon-row">
              <input id="pinInput" maxlength="6" inputmode="numeric" placeholder="Enter 6-digit PIN code" value="${pinResult && pinResult.pincode ? Store.escapeHTML(pinResult.pincode) : ''}">
              <button class="btn dark" style="min-height:44px;padding:8px 18px" type="submit">Check</button>
            </form>
            ${pinHtml}
          </div>
        </div>
      </div>

      ${fbt.length ? `<section style="margin-top:44px">
        <h2 style="font-size:1.7rem;margin-bottom:16px">Frequently bought together</h2>
        <div class="aiel-fbt-grid">${fbt.map(function (fp) {
          return `<div class="aiel-mini-card">
            <div class="line"><strong>${Store.escapeHTML(fp.name)}</strong><b>${Store.formatINR(fp.cost)}</b></div>
            <small>${Store.escapeHTML(fp.print)} · ${Store.escapeHTML(fp.weight)}</small>
            <div style="display:flex;gap:8px;margin-top:8px">
              <button type="button" class="btn dark" data-fbt-add="${Store.escapeHTML(fp.id)}">Quick add</button>
              <a class="btn outline" href="?id=${encodeURIComponent(fp.id)}">View</a>
            </div>
          </div>`;
        }).join('')}</div>
      </section>` : ''}

      ${related.length ? `<section style="margin-top:44px">
        <h2 style="font-size:1.7rem;margin-bottom:16px">Related products</h2>
        <div class="products">${related.map(renderMiniCard).join('')}</div>
      </section>` : ''}

      <section style="margin-top:48px" id="reviews">
        <h2 style="font-size:1.7rem;margin-bottom:14px">Customer reviews ${ratingInfo.count ? `(${ratingInfo.average} ★ · ${ratingInfo.count})` : ''}</h2>
        <div class="aiel-stack">${reviewsHtml}</div>
        ${reviewFormHtml}
      </section>
    `;
  }

  document.addEventListener('click', function (e) {
    const t = e.target;
    const fitBtn = t.closest('[data-pick-fit]');
    if (fitBtn) { selection.fit = fitBtn.dataset.pickFit; statusMsg = { text: '', kind: '' }; render(); return; }
    const colBtn = t.closest('[data-pick-color]');
    if (colBtn) { selection.color = colBtn.dataset.pickColor; statusMsg = { text: '', kind: '' }; render(); return; }
    const sizeBtn = t.closest('[data-pick-size]');
    if (sizeBtn) { selection.size = sizeBtn.dataset.pickSize; statusMsg = { text: '', kind: '' }; render(); return; }
    const posBtn = t.closest('[data-pick-pos]');
    if (posBtn) { selection.position = posBtn.dataset.pickPos; render(); return; }
    const qtyBtn = t.closest('[data-qty-step]');
    if (qtyBtn) {
      const stock = Catalog.getStockForSelection(product.id, selection.fit, selection.color, selection.size);
      selection.qty = Math.max(1, Math.min(Math.max(1, stock), selection.qty + Number(qtyBtn.dataset.qtyStep)));
      render();
      return;
    }
    if (t.closest('#prodWishBtn')) {
      Wishlist.toggleWishlist(product.id, selection);
      render();
      return;
    }
    if (t.closest('#prodAddBtn')) {
      try {
        addToBag(product, selection);
        statusMsg = { text: `Added ${selection.qty} × ${product.name} (${selection.color}, ${selection.size}) to bag.`, kind: 'ok' };
      } catch (err) {
        statusMsg = { text: err.message, kind: 'err' };
      }
      render();
      return;
    }
    const fbtBtn = t.closest('[data-fbt-add]');
    if (fbtBtn) {
      const fp = Catalog.getProduct(fbtBtn.dataset.fbtAdd);
      if (fp) {
        try {
          addToBag(fp, { fit: fp.fits[0], color: fp.palette[0], size: 'M', position: fp.pos[0], qty: 1, text: '' });
          statusMsg = { text: `Added ${fp.name} (M) to bag.`, kind: 'ok' };
        } catch (err) {
          statusMsg = { text: err.message, kind: 'err' };
        }
        render();
      }
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'prodText') selection.text = e.target.value;
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id === 'pinCheckForm') {
      e.preventDefault();
      const val = document.getElementById('pinInput').value.trim();
      try {
        pinResult = Shipping.checkPincode(val, product.weightGrams * selection.qty);
      } catch (err) {
        pinResult = { pincode: val, error: err.message };
      }
      render();
      return;
    }
    if (e.target.id === 'reviewForm') {
      e.preventDefault();
      try {
        Reviews.submitReview({
          productId: product.id,
          rating: Number(document.getElementById('revRating').value),
          title: document.getElementById('revTitle').value,
          body: document.getElementById('revBody').value
        });
        document.getElementById('revMsg').className = 'aiel-inline-msg ok';
        document.getElementById('revMsg').textContent = 'Thank you! Review submitted and awaiting studio approval.';
        e.target.reset();
      } catch (err) {
        document.getElementById('revMsg').className = 'aiel-inline-msg err';
        document.getElementById('revMsg').textContent = err.message;
      }
    }
  });

  document.addEventListener('DOMContentLoaded', function () {
    initSelection();
    render();
  });
})();
