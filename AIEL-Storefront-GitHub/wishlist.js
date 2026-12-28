'use strict';
document.addEventListener('DOMContentLoaded', async () => {
  const { api, esc, inr, getGuestWishlist, setGuestWishlist, getMe } = window.AIEL;
  const grid = document.getElementById('wishlistGrid');
  const statusEl = document.getElementById('wishlistStatus');

  async function render() {
    const user = await getMe();
    let items = [];
    if (user) {
      const data = await api('/api/wishlist');
      items = data.items;
      statusEl.innerHTML = `<p class="addon-muted" style="margin-bottom:20px">Signed in as <strong>${esc(user.email)}</strong> · Synced across your devices.</p>`;
    } else {
      const guestIds = getGuestWishlist();
      const { products } = await api('/api/products');
      items = products.filter(p => guestIds.includes(p.id)).map(p => ({
        product_id: p.id,
        tier_index: p.tierIndex,
        slug: p.slug,
        name: p.name,
        description: p.description,
        print_label: p.printLabel,
        fabric_weight: p.fabricWeight,
        base_price_inr: p.basePriceInr,
        fits: p.fits
      }));
      statusEl.innerHTML = `<p class="addon-muted" style="margin-bottom:20px">Saved in this browser. <a class="inline" href="/account">Sign in</a> to sync your wishlist to your account.</p>`;
    }

    if (!items.length) {
      grid.innerHTML = `<div class="addon-card"><p>Your wishlist is empty.</p><a class="btn lime" style="margin-top:14px" href="/#shop">Shop packages</a></div>`;
      return;
    }

    grid.innerHTML = items.map(item => `
      <article class="product">
        <a class="photo-btn" href="/product?id=${item.product_id}">
          <span class="productshot ${item.tier_index !== null && item.tier_index !== undefined ? 'pic' + item.tier_index : ''}" style="${item.tier_index === null || item.tier_index === undefined ? `background:url(${esc(item.image_url || 'assets/collection.webp')}) center/cover` : ''}"></span>
          <span class="tag">${esc(item.print_label || item.category || 'Custom')}</span>
        </a>
        <div class="line"><h3>${esc(item.name)}</h3><b><small>From</small> ${inr(item.base_price_inr)}</b></div>
        <p>${esc(item.description)}</p>
        <p class="fit">${esc(item.fabric_weight || '')}</p>
        <div class="addon-row">
          <a class="btn dark addon-btn-sm" style="flex:1" href="/product?id=${item.product_id}">View &amp; Customize</a>
          <button class="btn outline addon-btn-sm" style="width:auto" data-remove-wish="${item.product_id}">Remove</button>
        </div>
      </article>`).join('');

    grid.querySelectorAll('[data-remove-wish]').forEach(btn => {
      btn.onclick = async () => {
        const pid = Number(btn.dataset.removeWish);
        if (user) {
          await api(`/api/wishlist/${pid}`, { method: 'DELETE' });
        } else {
          setGuestWishlist(getGuestWishlist().filter(x => x !== pid));
        }
        render();
      };
    });
  }

  render();
});
