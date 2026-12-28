(function () {
  'use strict';

  const Store = window.AIELStore;
  const Auth = window.AIELAuth;
  const Export = window.AIELExport;

  let authTab = 'login';
  let editingAddress = null;
  let notice = { text: '', kind: '' };

  function renderLoggedOut() {
    const main = document.getElementById('accountMain');
    main.innerHTML = `
      <div class="aiel-page-head">
        <div><h2>Customer Account</h2><p>Sign in to manage addresses, preferences, order history, and sync your wishlist.</p></div>
        <a class="btn outline" href="../index.html#shop">Back to shop</a>
      </div>
      <div class="aiel-grid-2">
        <div class="aiel-card">
          <div class="aiel-tabs">
            <button type="button" data-auth-tab="login" aria-selected="${authTab === 'login'}">Sign in</button>
            <button type="button" data-auth-tab="signup" aria-selected="${authTab === 'signup'}">Create account</button>
          </div>
          ${authTab === 'login' ? `
            <form id="loginForm" class="aiel-stack">
              <div class="aiel-field-group"><label for="loginEmail">Email</label><input id="loginEmail" type="email" required value="customer@aielstudio.in"></div>
              <div class="aiel-field-group"><label for="loginPass">Password</label><input id="loginPass" type="password" required value="Pondy@2026"></div>
              <button class="btn lime" type="submit">Sign in</button>
              <p class="hint">Demo customer: <code>customer@aielstudio.in</code> / <code>Pondy@2026</code><br>Demo studio admin: <code>admin@aielstudio.in</code> / <code>Admin@2026</code></p>
            </form>
          ` : `
            <form id="signupForm" class="aiel-stack">
              <div class="aiel-field-group"><label for="regName">Full name</label><input id="regName" required placeholder="Your name"></div>
              <div class="aiel-field-group"><label for="regEmail">Email</label><input id="regEmail" type="email" required placeholder="you@example.com"></div>
              <div class="aiel-field-group"><label for="regPhone">WhatsApp / Phone</label><input id="regPhone" placeholder="10-digit mobile number"></div>
              <div class="aiel-field-group"><label for="regPass">Password (6+ chars)</label><input id="regPass" type="password" minlength="6" required></div>
              <button class="btn lime" type="submit">Create account &amp; merge wishlist</button>
            </form>
          `}
          ${notice.text ? `<div class="aiel-inline-msg ${notice.kind}">${Store.escapeHTML(notice.text)}</div>` : ''}
        </div>
        <div class="aiel-card soft aiel-stack">
          <h3>Why create an account?</h3>
          <p>Save delivery addresses with state GST codes, merge your guest wishlist automatically, track shipments and AWB timelines, download GST invoices, and export all your data anytime.</p>
          <a class="btn dark" style="align-self:flex-start" href="../wishlist/">View guest wishlist</a>
        </div>
      </div>`;
  }

  function renderLoggedIn(session) {
    const main = document.getElementById('accountMain');
    const addresses = Auth.listAddresses(session.id);
    const prefs = session.preferences || {};

    const stateOptions = Store.INDIAN_STATES.map(function (st) {
      const selected = (editingAddress ? editingAddress.stateCode : '34') === st[0];
      return `<option value="${st[0]}" ${selected ? 'selected' : ''}>${st[1]} (${st[0]})</option>`;
    }).join('');

    const addrCards = addresses.length
      ? addresses.map(function (a) {
          return `<div class="aiel-card" style="padding:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <strong>${Store.escapeHTML(a.label)} ${a.isDefault ? '<span class="aiel-badge lime">Default</span>' : ''}</strong>
              <div style="display:flex;gap:10px">
                <button type="button" class="textbtn" data-edit-addr="${Store.escapeHTML(a.id)}">Edit</button>
                <button type="button" class="textbtn" data-del-addr="${Store.escapeHTML(a.id)}">Delete</button>
              </div>
            </div>
            <p style="margin-top:6px">${Store.escapeHTML(a.recipientName)} · ${Store.escapeHTML(a.phone)}</p>
            <p style="color:var(--grey)">${Store.escapeHTML(a.line1)}${a.line2 ? ', ' + Store.escapeHTML(a.line2) : ''}, ${Store.escapeHTML(a.city)}, ${Store.escapeHTML(a.state)} (${Store.escapeHTML(a.stateCode)}) - ${Store.escapeHTML(a.pincode)}</p>
          </div>`;
        }).join('')
      : '<p style="color:var(--grey)">No saved addresses yet.</p>';

    main.innerHTML = `
      <div class="aiel-page-head">
        <div><h2>Welcome, ${Store.escapeHTML(session.name)}</h2><p>${Store.escapeHTML(session.email)} · Role: <strong>${Store.escapeHTML(session.role)}</strong></p></div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <a class="btn outline" href="../orders/">Order history</a>
          <a class="btn outline" href="../wishlist/">Wishlist</a>
          ${session.role === 'admin' ? '<a class="btn lime" href="../admin/">Open /admin</a>' : ''}
          <button type="button" class="btn dark" id="logoutBtn">Sign out</button>
        </div>
      </div>

      ${notice.text ? `<div class="aiel-inline-msg ${notice.kind}" style="margin-bottom:16px">${Store.escapeHTML(notice.text)}</div>` : ''}

      <div class="aiel-grid-2">
        <section class="aiel-card">
          <h3 style="margin-bottom:14px">Profile &amp; Preferences</h3>
          <form id="profileForm" class="aiel-stack">
            <div class="aiel-field-group"><label for="profName">Full name</label><input id="profName" required value="${Store.escapeHTML(session.name)}"></div>
            <div class="aiel-field-group"><label for="profPhone">Phone / WhatsApp</label><input id="profPhone" value="${Store.escapeHTML(session.phone)}"></div>
            <div class="aiel-field-group"><label for="profGstin">Buyer GSTIN (optional, for B2B tax invoices)</label><input id="profGstin" maxlength="15" value="${Store.escapeHTML(session.gstin)}" placeholder="e.g. 34AABCU9603R1ZM"></div>
            <div class="aiel-grid-2">
              <div class="aiel-field-group"><label for="prefFit">Preferred fit</label><select id="prefFit"><option ${prefs.defaultFit === 'Regular' ? 'selected' : ''}>Regular</option><option ${prefs.defaultFit === 'Oversized' ? 'selected' : ''}>Oversized</option><option ${prefs.defaultFit === 'Oversized acid wash' ? 'selected' : ''}>Oversized acid wash</option></select></div>
              <div class="aiel-field-group"><label for="prefSize">Preferred size</label><select id="prefSize">${Store.SIZES.map(function (s) { return `<option ${prefs.defaultSize === s ? 'selected' : ''}>${s}</option>`; }).join('')}</select></div>
            </div>
            <label style="display:flex;align-items:center;gap:8px;font-weight:700"><input id="prefWa" type="checkbox" style="width:auto" ${prefs.whatsappUpdates !== false ? 'checked' : ''}> Receive mockup &amp; tracking updates on WhatsApp</label>
            <button class="btn lime" type="submit" style="align-self:flex-start">Save profile &amp; preferences</button>
          </form>

          <div class="aiel-addon-box">
            <h4>Your Data Export</h4>
            <p class="hint" style="margin-bottom:10px">Download a copy of your profile, saved addresses, orders, wishlist, and reviews.</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap">
              <button type="button" class="btn outline" id="exportJsonBtn" style="min-height:42px;padding:8px 16px">Download JSON</button>
              <button type="button" class="btn outline" id="exportCsvBtn" style="min-height:42px;padding:8px 16px">Download CSV</button>
            </div>
          </div>
        </section>

        <section class="aiel-stack">
          <div class="aiel-card">
            <h3 style="margin-bottom:14px">${editingAddress ? 'Edit Address' : 'Saved Addresses'}</h3>
            <div class="aiel-stack" style="margin-bottom:18px">${addrCards}</div>
            <form id="addressForm" class="aiel-stack" style="border-top:1px solid var(--line);padding-top:16px">
              <h4>${editingAddress ? 'Update address' : 'Add a new address'}</h4>
              <div class="aiel-grid-2">
                <div class="aiel-field-group"><label for="addrLabel">Label</label><input id="addrLabel" value="${Store.escapeHTML((editingAddress && editingAddress.label) || 'Home')}"></div>
                <div class="aiel-field-group"><label for="addrRecipient">Recipient name</label><input id="addrRecipient" required value="${Store.escapeHTML((editingAddress && editingAddress.recipientName) || session.name)}"></div>
              </div>
              <div class="aiel-grid-2">
                <div class="aiel-field-group"><label for="addrPhone">Phone</label><input id="addrPhone" required value="${Store.escapeHTML((editingAddress && editingAddress.phone) || session.phone)}"></div>
                <div class="aiel-field-group"><label for="addrPin">PIN code</label><input id="addrPin" required maxlength="6" inputmode="numeric" value="${Store.escapeHTML((editingAddress && editingAddress.pincode) || '')}"></div>
              </div>
              <div class="aiel-field-group"><label for="addrLine1">Address line 1</label><input id="addrLine1" required value="${Store.escapeHTML((editingAddress && editingAddress.line1) || '')}"></div>
              <div class="aiel-field-group"><label for="addrLine2">Address line 2</label><input id="addrLine2" value="${Store.escapeHTML((editingAddress && editingAddress.line2) || '')}"></div>
              <div class="aiel-grid-2">
                <div class="aiel-field-group"><label for="addrCity">City</label><input id="addrCity" required value="${Store.escapeHTML((editingAddress && editingAddress.city) || '')}"></div>
                <div class="aiel-field-group"><label for="addrState">State (GST place of supply)</label><select id="addrState">${stateOptions}</select></div>
              </div>
              <label style="display:flex;align-items:center;gap:8px;font-weight:700"><input id="addrDef" type="checkbox" style="width:auto" ${editingAddress && editingAddress.isDefault ? 'checked' : ''}> Set as default delivery address</label>
              <div style="display:flex;gap:10px">
                <button class="btn dark" type="submit">${editingAddress ? 'Update address' : 'Save address'}</button>
                ${editingAddress ? '<button class="btn outline" type="button" id="cancelEditAddr">Cancel</button>' : ''}
              </div>
            </form>
          </div>
        </section>
      </div>`;
  }

  function render() {
    window.AIELShell.renderSubpageChrome('account');
    const session = Auth.getSession();
    if (!session) renderLoggedOut();
    else renderLoggedIn(session);
  }

  document.addEventListener('click', function (e) {
    const tabBtn = e.target.closest('[data-auth-tab]');
    if (tabBtn) { authTab = tabBtn.dataset.authTab; notice = { text: '', kind: '' }; render(); return; }
    if (e.target.id === 'logoutBtn') { Auth.logout(); editingAddress = null; notice = { text: 'Signed out.', kind: 'ok' }; render(); return; }
    if (e.target.id === 'cancelEditAddr') { editingAddress = null; render(); return; }
    if (e.target.id === 'exportJsonBtn') { Export.downloadCustomerJSON(); return; }
    if (e.target.id === 'exportCsvBtn') { Export.downloadCustomerCSV(); return; }
    const editBtn = e.target.closest('[data-edit-addr]');
    if (editBtn) {
      editingAddress = Auth.listAddresses().find(function (a) { return a.id === editBtn.dataset.editAddr; }) || null;
      render();
      return;
    }
    const delBtn = e.target.closest('[data-del-addr]');
    if (delBtn) {
      Auth.deleteAddress(delBtn.dataset.delAddr);
      if (editingAddress && editingAddress.id === delBtn.dataset.delAddr) editingAddress = null;
      notice = { text: 'Address deleted.', kind: 'ok' };
      render();
    }
  });

  document.addEventListener('submit', async function (e) {
    e.preventDefault();
    try {
      if (e.target.id === 'loginForm') {
        await Auth.login(document.getElementById('loginEmail').value, document.getElementById('loginPass').value);
        notice = { text: 'Signed in. Any guest wishlist items have been merged.', kind: 'ok' };
        render();
      } else if (e.target.id === 'signupForm') {
        await Auth.signup({
          name: document.getElementById('regName').value,
          email: document.getElementById('regEmail').value,
          phone: document.getElementById('regPhone').value,
          password: document.getElementById('regPass').value
        });
        notice = { text: 'Account created and guest wishlist merged.', kind: 'ok' };
        render();
      } else if (e.target.id === 'profileForm') {
        Auth.updateProfile({
          name: document.getElementById('profName').value,
          phone: document.getElementById('profPhone').value,
          gstin: document.getElementById('profGstin').value,
          preferences: {
            defaultFit: document.getElementById('prefFit').value,
            defaultSize: document.getElementById('prefSize').value,
            whatsappUpdates: document.getElementById('prefWa').checked
          }
        });
        notice = { text: 'Profile and preferences saved.', kind: 'ok' };
        render();
      } else if (e.target.id === 'addressForm') {
        const stSelect = document.getElementById('addrState');
        Auth.saveAddress({
          id: editingAddress ? editingAddress.id : undefined,
          label: document.getElementById('addrLabel').value,
          recipientName: document.getElementById('addrRecipient').value,
          phone: document.getElementById('addrPhone').value,
          pincode: document.getElementById('addrPin').value,
          line1: document.getElementById('addrLine1').value,
          line2: document.getElementById('addrLine2').value,
          city: document.getElementById('addrCity').value,
          stateCode: stSelect.value,
          isDefault: document.getElementById('addrDef').checked
        });
        editingAddress = null;
        notice = { text: 'Address saved.', kind: 'ok' };
        render();
      }
    } catch (err) {
      notice = { text: err.message, kind: 'err' };
      render();
    }
  });

  document.addEventListener('DOMContentLoaded', render);
})();
