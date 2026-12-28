(function (global) {
  'use strict';

  function rootPrefix() {
    // Pages under /wishlist/, /account/, /orders/, /product/, /admin/ sit 1 level below root
    const path = global.location.pathname;
    if (/\/(wishlist|account|orders|product|admin)(\/|$)/.test(path)) return '../';
    return '';
  }

  function svgSpriteBlock() {
    return `<svg width="0" height="0" aria-hidden="true" style="position:absolute;overflow:hidden" xmlns="http://www.w3.org/2000/svg"><defs>
<symbol id="i-word" viewBox="0 0 108 39"><g fill="currentColor" stroke="none" transform="matrix(1 0 -.15 1 6 0)"><path d="M0 37 12 2h14l9 35H24l-1.3-6h-10L11 37zm14.8-14h6.4l-2.7-13z" fill-rule="evenodd"/><path d="M38 2h10v35H38zM52 2h26v8H62v5.5h14v7.2H62V29h16v8H52zM82 2h10v26h13v9H82z"/></g></symbol>
<symbol id="i-spark" viewBox="0 0 24 24"><path d="M12 0c1.6 8.8 3.2 10.5 12 12-8.8 1.5-10.4 3.2-12 12C10.6 15.2 8.8 13.5 0 12 8.8 10.5 10.5 8.8 12 0Z" fill="currentColor" stroke="none"/></symbol>
<symbol id="i-wa" viewBox="0 0 24 24"><path d="M20.8 11.8a9 9 0 0 1-13.35 7.97L3 21l1.27-4.4a9 9 0 1 1 16.53-4.8Z"/><path d="M7.3 8.8c.3-1.7 1.5-2 2-1.9.7.2 1.4 2.2 1.4 2.6 0 .5-.9 1.1-.9 1.4.3 1.2 2.1 2.8 3.4 3.2.5 0 .9-1.3 1.5-1.3.4 0 2.3.9 2.4 1.4.3 1.1-.9 2.3-2.4 2.4-2.6.2-7.9-4.1-7.4-7.8Z" stroke="none" fill="currentColor"/></symbol>
<symbol id="i-bag" viewBox="0 0 24 24"><path d="M4.2 7.5h15.6l1 12.2c.06.9-.55 1.55-1.5 1.55H4.7c-.95 0-1.56-.65-1.5-1.55z"/><path d="M8.4 10.3V6a3.6 3.6 0 1 1 7.2 0v4.3"/></symbol>
<symbol id="i-heart" viewBox="0 0 24 24"><path d="M12 20.4s-7.5-4.7-9.2-9A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 9.2 4.8c-1.7 4.3-9.2 9-9.2 9Z"/></symbol>
<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></symbol>
<symbol id="i-pin" viewBox="0 0 24 24"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.75"/></symbol>
<symbol id="i-plus" viewBox="0 0 24 24"><path d="M4 12h16M12 4v16"/></symbol>
<symbol id="i-minus" viewBox="0 0 24 24"><path d="M4 12h16"/></symbol>
<symbol id="i-file" viewBox="0 0 24 24"><path d="M5 21V3h10l4 4v14ZM14 3v5h5M8.5 12h7M8.5 16h5"/></symbol>
<symbol id="i-ig" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.1"/><circle cx="17.8" cy="6.4" r="1" fill="currentColor" stroke="none"/></symbol>
<symbol id="i-star" viewBox="0 0 24 24"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9Z"/></symbol>
</defs></svg>`;
  }

  function renderSubpageChrome(activeSection) {
    const p = rootPrefix();
    const session = global.AIELAuth ? global.AIELAuth.getSession() : null;
    const wishCount = global.AIELWishlist ? global.AIELWishlist.listWishlist().length : 0;
    let bagCount = 0;
    try {
      const bag = JSON.parse(localStorage.getItem('aiel-bag-v1') || '[]');
      bagCount = Array.isArray(bag) ? bag.reduce(function (s, x) { return s + Number(x.qty || 0); }, 0) : 0;
    } catch (_) {}

    const headerMount = document.getElementById('aiel-sub-header');
    if (headerMount) {
      headerMount.innerHTML = svgSpriteBlock() + `
<div class="notice"><svg class="icon"><use href="#i-spark"/></svg> No minimum order <span>·</span> Custom tees from ₹499 <svg class="icon"><use href="#i-spark"/></svg></div>
<header>
 <div class="wrap navrow">
  <a href="${p}index.html" class="brand" aria-label="AIEL Design & Printing Studio home"><svg><use href="#i-word"/></svg><span>Design &amp;<br>Printing Studio</span></a>
  <nav aria-label="Subpage navigation" style="display:flex;gap:clamp(14px,2vw,28px)">
   <a href="${p}index.html#shop">Shop T-shirts</a>
   <a href="${p}wishlist/" style="${activeSection === 'wishlist' ? 'color:#6445a6' : ''}">Wishlist (${wishCount})</a>
   <a href="${p}orders/" style="${activeSection === 'orders' ? 'color:#6445a6' : ''}">Orders</a>
   <a href="${p}account/" style="${activeSection === 'account' ? 'color:#6445a6' : ''}">${session ? global.AIELStore.escapeHTML(session.name.split(' ')[0]) : 'Account'}</a>
   ${session && session.role === 'admin' ? `<a href="${p}admin/" style="${activeSection === 'admin' ? 'color:#6445a6' : ''}">Admin</a>` : ''}
  </nav>
  <div class="tools">
   <a class="whats" href="https://wa.me/919150234277" target="_blank" rel="noopener"><svg class="icon"><use href="#i-wa"/></svg><span>WhatsApp</span></a>
   <a class="aiel-tool-link" href="${p}index.html#shop" aria-label="Back to storefront bag"><svg class="icon"><use href="#i-bag"/></svg><span class="aiel-tool-badge">${bagCount}</span></a>
  </div>
 </div>
</header>`;
    }

    const footerMount = document.getElementById('aiel-sub-footer');
    if (footerMount) {
      footerMount.innerHTML = `<footer><div class="wrap">
 <div class="footrow">
  <div><a href="${p}index.html" class="brand" aria-label="Back to AIEL home"><svg><use href="#i-word"/></svg><span>Design &amp;<br>Printing Studio</span></a><p>Puducherry, India</p></div>
  <div><h3>Shop</h3><a href="${p}index.html#shop">All packages</a><a href="${p}wishlist/">Wishlist</a><a href="${p}product/?id=essential">Product details</a></div>
  <div><h3>Account</h3><a href="${p}account/">Profile &amp; addresses</a><a href="${p}orders/">Order history</a><a href="${p}admin/">Studio admin</a></div>
  <div><h3>Get in touch</h3><a href="https://wa.me/919150234277" target="_blank" rel="noopener"><svg class="icon"><use href="#i-wa"/></svg>+91 91502 34277</a><a href="https://www.instagram.com/aieldesignstudio/" target="_blank" rel="noopener"><svg class="icon"><use href="#i-ig"/></svg>@aieldesignstudio</a></div>
 </div>
 <div class="copyright">© 2026 AIEL Design &amp; Printing Studio</div>
</div></footer>`;
    }
  }

  global.AIELShell = {
    rootPrefix,
    renderSubpageChrome
  };
})(window);
