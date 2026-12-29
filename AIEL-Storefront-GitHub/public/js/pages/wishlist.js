(function () {
  'use strict';

  const Store = window.AIELStore;
  const Auth = window.AIELAuth;
  const Catalog = window.AIELCatalog;
  const Wishlist = window.AIELWishlist;
  const Reviews = window.AIELReviews;

  function render() {
    window.AIELShell.renderSubpageChrome('wishlist');
    const main = document.getElementById('wishlistMain');
    const session = Auth.getSession();
    const items = Wishlist.listWishlist();

    const banner = session
      ? `<p>Signed in as <strong>${Store.escapeHTML(session.name)}</strong>. Your saved items stay synced with your account.</p>`
      : `<p>Viewing guest wishlist saved in this browser. <a href="../account/" style="text-decoration:underline;font-weight:700">Sign in or sign up</a> to sync and merge these items into your account.</p>`;

    if (!items.length) {
      main.innerHTML = `
        <div class="aiel-page-head">
          <div><h2>Your Wishlist</h2>${banner}</div>
          <a class="btn lime" href="../index.html#shop">Browse packages</a>
        </div>
        <div class="aiel-card" style="text-align:center;padding:48px 20px">
          <h3>No saved T-shirts yet</h3>
          <p style="color:var(--grey);margin:10px 0 22px">Tap the heart icon on any package card or product page to save designs for later.</p>
          <a class="btn dark" href="../index.html#shop">Explore custom tees</a>
        </div>`;
      return;
    }

    const cards = items.map(function (w) {
      const p = Catalog.getProduct(w.productId);
      if (!p) return '';
      const rating = Reviews.getProductRating(p.id);
      const fit = w.variantFit || p.fits[0];
      const color = w.variantColor || p.palette[0];
      const size = w.variantSize || 'M';
      const stock = Catalog.getStockForSelection(p.id, fit, color, size);
      const stockPill = stock <= 0
        ? '<span class="aiel-stock-pill out">Out of stock</span>'
        : stock <= 5
          ? `<span class="aiel-stock-pill low">Only ${stock} left (${size})</span>`
          : `<span class="aiel-stock-pill">In stock (${stock} in ${size})</span>`;

      const pic = p.picClass ? `<span class="productshot ${p.picClass}" role="img" aria-label="${Store.escapeHTML(p.sample)}"></span>` : `<span class="productshot pic1"></span>`;

      return `<article class="product aiel-card" style="padding:14px">
        <a class="photo-btn" href="../product/?id=${encodeURIComponent(p.id)}" aria-label="View ${Store.escapeHTML(p.name)}">
          ${pic}
          <span class="tag">${Store.escapeHTML(p.print)}</span>
        </a>
        <div class="line"><h3>${Store.escapeHTML(p.name)}</h3><b><small>From</small> ${Store.formatINR(p.cost)}</b></div>
        <p>${Store.escapeHTML(p.description)}</p>
        <p class="fit">${Store.escapeHTML(fit)} · ${Store.escapeHTML(color)} · Size ${Store.escapeHTML(size)}</p>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
          ${stockPill}
          <span class="aiel-stars">${rating.count ? `★ ${rating.average} (${rating.count})` : 'No reviews yet'}</span>
        </div>
        <div style="display:flex;gap:8px">
          <a class="btn dark" style="flex:1;min-height:42px;padding:8px 14px" href="../product/?id=${encodeURIComponent(p.id)}&fit=${encodeURIComponent(fit)}&color=${encodeURIComponent(color)}&size=${encodeURIComponent(size)}">Customize / Add</a>
          <button class="btn outline" style="min-height:42px;padding:8px 14px" data-remove-wish="${Store.escapeHTML(w.id)}">Remove</button>
        </div>
      </article>`;
    }).join('');

    main.innerHTML = `
      <div class="aiel-page-head">
        <div><h2>Your Wishlist (${items.length})</h2>${banner}</div>
        <a class="btn outline" href="../index.html#shop">Continue shopping</a>
      </div>
      <div class="products">${cards}</div>`;
  }

  document.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-remove-wish]');
    if (!btn) return;
    Wishlist.removeWishlistItem(btn.dataset.removeWish);
    render();
  });

  window.addEventListener('aiel:wishlist-changed', render);
  document.addEventListener('DOMContentLoaded', render);
})();
