'use strict';
window.AIEL = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

  async function api(url, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      opts = { ...opts, body: JSON.stringify(opts.body) };
    }
    const res = await fetch(url, { credentials: 'include', ...opts, headers });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok) {
      const msg = (data && data.error) ? data.error : `Request failed (${res.status})`;
      throw Object.assign(new Error(msg), { status: res.status, data });
    }
    return data;
  }

  function getGuestWishlist() {
    try {
      const arr = JSON.parse(localStorage.getItem('aiel-wishlist-v1') || '[]');
      return Array.isArray(arr) ? arr.map(Number).filter(n => Number.isInteger(n) && n > 0) : [];
    } catch { return []; }
  }

  function setGuestWishlist(ids) {
    try { localStorage.setItem('aiel-wishlist-v1', JSON.stringify(Array.from(new Set(ids)))); } catch {}
  }

  function getBag() {
    try {
      const arr = JSON.parse(localStorage.getItem('aiel-bag-v1') || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function setBag(items) {
    try { localStorage.setItem('aiel-bag-v1', JSON.stringify(items)); } catch {}
    window.dispatchEvent(new CustomEvent('aiel:bag-set', { detail: items }));
  }

  async function getMe() {
    try { return (await api('/api/auth/me')).user; } catch { return null; }
  }

  return { esc, inr, api, getGuestWishlist, setGuestWishlist, getBag, setBag, getMe };
})();
