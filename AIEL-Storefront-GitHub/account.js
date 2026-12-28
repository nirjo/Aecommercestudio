'use strict';
document.addEventListener('DOMContentLoaded', async () => {
  const { api, esc, getGuestWishlist, setGuestWishlist } = window.AIEL;
  const root = document.getElementById('accountApp');

  async function render() {
    const user = await window.AIEL.getMe();
    if (!user) {
      root.innerHTML = `
        <div class="sectionhead"><h2>Customer account</h2></div>
        <div class="addon-grid">
          <section class="addon-card">
            <h3>Sign in</h3>
            <form id="loginForm" class="addon-stack">
              <label class="field">Email<input type="email" name="email" required></label>
              <label class="field">Password<input type="password" name="password" required></label>
              <div id="loginMsg"></div>
              <button class="btn dark" type="submit">Sign in</button>
            </form>
          </section>
          <section class="addon-card">
            <h3>Create account</h3>
            <form id="signupForm" class="addon-stack">
              <label class="field">Full name<input type="text" name="name" required></label>
              <label class="field">Email<input type="email" name="email" required></label>
              <label class="field">Phone<input type="tel" name="phone" placeholder="+91 ..."></label>
              <label class="field">Password (min 6 chars)<input type="password" name="password" minlength="6" required></label>
              <div id="signupMsg"></div>
              <button class="btn lime" type="submit">Create account</button>
            </form>
          </section>
        </div>`;
      bindAuthForms();
      return;
    }

    const { addresses } = await api('/api/account/addresses');
    const prefs = user.preferences || {};
    root.innerHTML = `
      <div class="addon-subnav">
        <a href="/account" aria-current="page">Profile &amp; Addresses</a>
        <a href="/orders">Order History</a>
        <a href="/wishlist">Wishlist</a>
        ${user.role === 'admin' ? '<a href="/admin">Admin Back Office</a>' : ''}
        <button id="logoutBtn" class="btn outline addon-btn-sm" style="margin-left:auto">Sign out (${esc(user.email)})</button>
      </div>
      <div class="addon-grid">
        <section class="addon-card">
          <h3>Profile &amp; Preferences</h3>
          <form id="profileForm" class="addon-stack">
            <label class="field">Full name<input type="text" name="name" value="${esc(user.name)}" required></label>
            <label class="field">Phone<input type="tel" name="phone" value="${esc(user.phone || '')}"></label>
            <label class="field">Preferred size
              <select name="defaultSize">
                ${['', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'].map(s => `<option value="${s}" ${prefs.defaultSize === s ? 'selected' : ''}>${s || 'No preference'}</option>`).join('')}
              </select>
            </label>
            <label class="field">Preferred fit
              <select name="defaultFit">
                ${['', 'Regular', 'Oversized', 'Oversized acid wash'].map(f => `<option value="${f}" ${prefs.defaultFit === f ? 'selected' : ''}>${f || 'No preference'}</option>`).join('')}
              </select>
            </label>
            <div id="profileMsg"></div>
            <button class="btn dark" type="submit">Save profile</button>
          </form>
          <div class="addon-box">
            <h4>Export my data</h4>
            <p class="addon-muted">Download your profile, addresses, orders, wishlist, and reviews.</p>
            <div class="addon-row" style="margin-top:10px">
              <a class="btn outline addon-btn-sm" href="/api/account/export?format=json" download>Download JSON</a>
              <a class="btn outline addon-btn-sm" href="/api/account/export?format=csv" download>Download CSV</a>
            </div>
          </div>
        </section>
        <section class="addon-card">
          <h3>Saved Addresses</h3>
          <div class="addon-stack" style="margin-bottom:16px">
            ${addresses.length ? addresses.map(a => `
              <div class="addon-box" style="margin-top:0">
                <div class="addon-row-between">
                  <strong>${esc(a.label)} ${a.is_default ? '<span class="addon-pill lime">Default</span>' : ''}</strong>
                  <button class="textbtn" data-del-addr="${a.id}">Delete</button>
                </div>
                <p class="addon-muted">${esc(a.recipient_name)} · ${esc(a.phone)}<br>${esc(a.line1)}${a.line2 ? ', ' + esc(a.line2) : ''}<br>${esc(a.city)}, ${esc(a.state)} - ${esc(a.pincode)}</p>
              </div>`).join('') : '<p class="addon-muted">No saved addresses yet.</p>'}
          </div>
          <h4>Add new address</h4>
          <form id="addrForm" class="addon-stack">
            <label class="field">Label<input type="text" name="label" value="Home" required></label>
            <label class="field">Recipient name<input type="text" name="recipient_name" value="${esc(user.name)}" required></label>
            <label class="field">Phone<input type="tel" name="phone" value="${esc(user.phone || '')}" required></label>
            <label class="field">Address line 1<input type="text" name="line1" required></label>
            <label class="field">Address line 2<input type="text" name="line2"></label>
            <div class="addon-row">
              <label class="field" style="flex:1">City<input type="text" name="city" required></label>
              <label class="field" style="flex:1">State<input type="text" name="state" required></label>
              <label class="field" style="width:120px">PIN code<input type="text" name="pincode" pattern="[1-9][0-9]{5}" maxlength="6" required></label>
            </div>
            <label class="addon-row"><input type="checkbox" name="is_default" style="width:auto"> Set as default address</label>
            <div id="addrMsg"></div>
            <button class="btn lime" type="submit">Save address</button>
          </form>
        </section>
      </div>`;

    document.getElementById('logoutBtn').onclick = async () => {
      await api('/api/auth/logout', { method: 'POST' });
      render();
    };
    document.getElementById('profileForm').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/account/profile', {
          method: 'PUT',
          body: {
            name: fd.get('name'),
            phone: fd.get('phone'),
            preferences: { defaultSize: fd.get('defaultSize'), defaultFit: fd.get('defaultFit') }
          }
        });
        document.getElementById('profileMsg').innerHTML = '<div class="addon-alert success">Profile saved.</div>';
      } catch (err) {
        document.getElementById('profileMsg').innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
      }
    };
    document.getElementById('addrForm').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/account/addresses', {
          method: 'POST',
          body: {
            label: fd.get('label'),
            recipient_name: fd.get('recipient_name'),
            phone: fd.get('phone'),
            line1: fd.get('line1'),
            line2: fd.get('line2'),
            city: fd.get('city'),
            state: fd.get('state'),
            pincode: fd.get('pincode'),
            is_default: fd.get('is_default') === 'on'
          }
        });
        render();
      } catch (err) {
        document.getElementById('addrMsg').innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
      }
    };
    root.querySelectorAll('[data-del-addr]').forEach(b => {
      b.onclick = async () => {
        await api(`/api/account/addresses/${b.dataset.delAddr}`, { method: 'DELETE' });
        render();
      };
    });
  }

  function bindAuthForms() {
    document.getElementById('loginForm').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/auth/login', {
          method: 'POST',
          body: { email: fd.get('email'), password: fd.get('password'), guestWishlist: getGuestWishlist() }
        });
        setGuestWishlist([]);
        render();
      } catch (err) {
        document.getElementById('loginMsg').innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
      }
    };
    document.getElementById('signupForm').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/auth/signup', {
          method: 'POST',
          body: {
            name: fd.get('name'),
            email: fd.get('email'),
            phone: fd.get('phone'),
            password: fd.get('password'),
            guestWishlist: getGuestWishlist()
          }
        });
        setGuestWishlist([]);
        render();
      } catch (err) {
        document.getElementById('signupMsg').innerHTML = `<div class="addon-alert error">${esc(err.message)}</div>`;
      }
    };
  }

  render();
});
