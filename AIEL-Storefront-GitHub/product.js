'use strict';
document.addEventListener('DOMContentLoaded', async () => {
  const { api, esc, inr, getGuestWishlist, setGuestWishlist, getBag, setBag, getMe } = window.AIEL;
  const root = document.getElementById('productApp');
  const params = new URLSearchParams(location.search);
  const id = params.get('id') || params.get('tier') || '1';
  const querySuffix = params.get('tier') && !params.get('id') ? '?by=tier' : '';

  const [user, detail] = await Promise.all([
    getMe(),
    api(`/api/products/${encodeURIComponent(id)}${querySuffix}`)
  ]);
  const { product, related, frequentlyBought, reviews } = detail;

  let wishIds = new Set(getGuestWishlist());
  if (user) {
    const w = await api('/api/wishlist');
    wishIds = new Set(w.items.map(i => i.product_id));
  }

  const fits = [...new Set(product.variants.map(v => v.fit))];
  const colors = [...new Set(product.variants.map(v => v.color))];
  const sizes = [...new Set(product.variants.map(v => v.size))];
  const sel = {
    fit: fits[0] || '',
    color: colors[0] || '',
    size: sizes.includes('M') ? 'M' : (sizes[0] || ''),
    position: (product.positions && product.positions[0]) || 'Centre front',
    text: '',
    qty: 1
  };

  function currentVariant() {
    return product.variants.find(v => v.fit === sel.fit && v.color === sel.color && v.size === sel.size) || product.variants[0];
  }

  function renderCard(p) {
    const cls = (p.tierIndex !== null && p.tierIndex !== undefined) ? `pic${p.tierIndex}` : '';
    return `
      <article class="product">
        <a class="photo-btn" href="/product?id=${p.id}">
          <span class="productshot ${cls}" style="${!cls ? `background:url(${esc(p.imageUrl)}) center/cover` : ''}"></span>
          <span class="tag">${esc(p.printLabel || p.category)}</span>
        </a>
        <div class="line"><h3>${esc(p.name)}</h3><b><small>From</small> ${inr(p.basePriceInr)}</b></div>
        <p>${esc(p.description)}</p>
        <div class="addon-row">
          <a class="btn outline addon-btn-sm" style="flex:1" href="/product?id=${p.id}">View details</a>
          <button class="btn lime addon-btn-sm" style="flex:1" data-quick-add="${p.id}">Add to bag</button>
        </div>
      </article>`;
  }

  const isWished = wishIds.has(product.id);
  const avgText = product.rating.count ? `${product.rating.avg} ★ (${product.rating.count} reviews)` : 'No reviews yet';

  root.innerHTML = `
    <div class="addon-subnav">
      <a href="/#shop">← Back to packages</a>
      <span class="addon-pill">${esc(product.category)}</span>
      <span class="addon-pill lime">${esc(product.printLabel)}</span>
      <span class="addon-muted" style="margin-left:auto">HSN ${esc(product.hsnCode)} · GST ${product.gstRate}%</span>
    </div>
    <div class="addon-grid">
      <section class="addon-card" style="position:relative">
        <button id="wishBtn" class="addon-wish-btn" aria-pressed="${isWished}" title="Save to wishlist">♥</button>
        <span class="productshot ${product.tierIndex !== null && product.tierIndex !== undefined ? 'pic' + product.tierIndex : ''}" style="${product.tierIndex === null || product.tierIndex === undefined ? `background:url(${esc(product.imageUrl)}) center/cover` : ''}"></span>
        <div class="addon-product-meta" style="margin-top:14px">
          <span>${esc(avgText)}</span>
          <span>${esc(product.fabricWeight)} · ${esc(product.printDimensionsCm)}</span>
        </div>
      </section>

      <section class="addon-card addon-stack">
        <div class="addon-row-between">
          <h2>${esc(product.name)}</h2>
          <strong id="vPrice" style="font-size:1.5rem">${inr(product.basePriceInr)}</strong>
        </div>
        <p class="addon-muted">${esc(product.description)}</p>
        <div id="stockBadge"></div>

        <label class="field">Fit<select id="selFit">${fits.map(f => `<option>${esc(f)}</option>`).join('')}</select></label>
        <label class="field">Colour<select id="selColor">${colors.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
        <label class="field">Size<select id="selSize">${sizes.map(s => `<option ${s === sel.size ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
        <label class="field">Print position<select id="selPos">${(product.positions || ['Centre front']).map(p => `<option>${esc(p)}</option>`).join('')}</select></label>
        <label class="field">Text to print (optional)<input id="selText" maxlength="48" placeholder="Name, message or phrase"></label>
        <label class="field">Quantity<input id="selQty" type="number" min="1" max="999" value="1"></label>

        <div class="addon-row">
          <button id="addBagBtn" class="btn lime" style="flex:1">Add to bag</button>
          <a class="btn outline" href="/#shop">Open 2D Customizer</a>
        </div>
        <div id="bagMsg"></div>

        <div class="addon-box">
          <h4>Check delivery &amp; COD availability</h4>
          <div class="addon-row">
            <input id="pinInput" maxlength="6" placeholder="6-digit PIN (e.g. 605001)" style="flex:1">
            <button id="pinBtn" class="btn dark addon-btn-sm">Check</button>
          </div>
          <div id="pinResult" style="margin-top:8px"></div>
        </div>
      </section>
    </div>

    ${frequentlyBought.length ? `<section style="margin-top:42px"><div class="sectionhead"><h2>Frequently bought together</h2></div><div class="products">${frequentlyBought.map(renderCard).join('')}</div></section>` : ''}
    ${related.length ? `<section style="margin-top:42px"><div class="sectionhead"><h2>Related products</h2></div><div class="products">${related.map(renderCard).join('')}</div></section>` : ''}

    <section style="margin-top:42px" class="addon-card">
      <div class="addon-row-between"><h3>Customer Reviews</h3><span class="addon-muted">${esc(avgText)}</span></div>
      <div id="reviewsList" class="addon-stack" style="margin-top:12px">
        ${reviews.length ? reviews.map(r => `
          <div class="addon-box" style="margin-top:0">
            <div class="addon-row-between"><strong>${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} ${esc(r.title || '')}</strong><span class="addon-muted">${esc(r.author_name)}</span></div>
            <p style="margin-top:6px">${esc(r.comment)}</p>
          </div>`).join('') : '<p class="addon-muted">Verified buyers can review after delivery from Order History.</p>'}
      </div>
      ${user ? `
      <form id="reviewForm" class="addon-box addon-stack">
        <h4>Write a review (available for delivered orders)</h4>
        <div class="addon-row">
          <label class="field" style="width:140px">Rating
            <select name="rating"><option value="5">5 ★</option><option value="4">4 ★</option><option value="3">3 ★</option><option value="2">2 ★</option><option value="1">1 ★</option></select>
          </label>
          <label class="field" style="flex:1">Title<input name="title" placeholder="Great cotton quality" required></label>
        </div>
        <label class="field">Review<textarea name="comment" rows="3" required></textarea></label>
        <div id="revMsg"></div>
        <button class="btn dark addon-btn-sm" type="submit">Submit review</button>
      </form>` : ''}
    </section>`;

  function updateVariantView() {
    const v = currentVariant();
    document.getElementById('vPrice').textContent = inr(v ? v.price_inr : product.basePriceInr);
    const badge = document.getElementById('stockBadge');
    const addBtn = document.getElementById('addBagBtn');
    if (!v || v.stock <= 0) {
      badge.innerHTML = `<span class="addon-pill warn">Out of stock</span>`;
      addBtn.disabled = true;
    } else if (v.stock <= v.low_stock_threshold) {
      badge.innerHTML = `<span class="addon-pill warn">Low stock: ${v.stock} left (${esc(v.sku)})</span>`;
      addBtn.disabled = false;
    } else {
      badge.innerHTML = `<span class="addon-pill ok">In stock (${v.stock} available · ${esc(v.sku)})</span>`;
      addBtn.disabled = false;
    }
  }
  updateVariantView();

  ['selFit', 'selColor', 'selSize'].forEach(elId => {
    document.getElementById(elId).onchange = () => {
      sel.fit = document.getElementById('selFit').value;
      sel.color = document.getElementById('selColor').value;
      sel.size = document.getElementById('selSize').value;
      updateVariantView();
    };
  });

  document.getElementById('wishBtn').onclick = async e => {
    const btn = e.currentTarget;
    const active = btn.getAttribute('aria-pressed') === 'true';
    if (user) {
      if (active) await api(`/api/wishlist/${product.id}`, { method: 'DELETE' });
      else await api('/api/wishlist', { method: 'POST', body: { productId: product.id } });
    } else {
      const list = getGuestWishlist();
      const next = active ? list.filter(x => x !== product.id) : [...list, product.id];
      setGuestWishlist(next);
    }
    btn.setAttribute('aria-pressed', String(!active));
  };

  document.getElementById('addBagBtn').onclick = () => {
    const qty = Math.max(1, Math.min(999, Number(document.getElementById('selQty').value || 1)));
    const bag = getBag();
    bag.push({
      tier: product.tierIndex ?? 0,
      productId: product.id,
      variantId: currentVariant()?.id || null,
      qty,
      size: sel.size,
      color: sel.color,
      fit: sel.fit,
      position: document.getElementById('selPos').value,
      text: document.getElementById('selText').value.trim(),
      art: null,
      logo: null
    });
    setBag(bag);
    document.getElementById('bagMsg').innerHTML = `<div class="addon-alert success">Added to bag. <a class="inline" href="/">Open bag on storefront</a></div>`;
  };

  root.querySelectorAll('[data-quick-add]').forEach(b => {
    b.onclick = async () => {
      const pid = Number(b.dataset.quickAdd);
      const { product: rp } = await api(`/api/products/${pid}`);
      const v = rp.variants.find(x => x.stock > 0) || rp.variants[0];
      const bag = getBag();
      bag.push({
        tier: rp.tierIndex ?? 0,
        productId: rp.id,
        variantId: v?.id || null,
        qty: 1,
        size: v?.size || 'M',
        color: v?.color || 'White',
        fit: v?.fit || 'Regular',
        position: (rp.positions && rp.positions[0]) || 'Centre front',
        text: '',
        art: null,
        logo: null
      });
      setBag(bag);
      b.textContent = 'Added ✓';
    };
  });

  document.getElementById('pinBtn').onclick = async () => {
    const pin = document.getElementById('pinInput').value.trim();
    const out = document.getElementById('pinResult');
    try {
      const d = await api(`/api/shipping/pincode?pincode=${encodeURIComponent(pin)}`);
      out.innerHTML = d.serviceable
        ? `<div class="addon-alert success">Deliverable to <strong>${esc(d.city)}, ${esc(d.state)}</strong> · Est. ${d.estimatedDaysStandard} days (Express ${d.estimatedDaysExpress} days) · COD: <strong>${d.codAvailable ? 'Available' : 'Not available'}</strong></div>`
        : `<div class="addon-alert error">Sorry, delivery is currently unavailable for PIN ${esc(pin)}.</div>`;
    } catch (err) {
      out.innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
    }
  };

  const revForm = document.getElementById('reviewForm');
  if (revForm) {
    revForm.onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(revForm);
      try {
        await api('/api/reviews', {
          method: 'POST',
          body: { productId: product.id, rating: Number(fd.get('rating')), title: fd.get('title'), comment: fd.get('comment') }
        });
        location.reload();
      } catch (err) {
        document.getElementById('revMsg').innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
      }
    };
  }
});
