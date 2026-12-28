(function (global) {
  'use strict';

  const Store = global.AIELStore;

  async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(salt + ':' + password);
    if (global.crypto && global.crypto.subtle) {
      const digest = await global.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map(function (b) { return b.toString(16).padStart(2, '0'); })
        .join('');
    }
    // Fallback deterministic hash for non-HTTPS test runners
    let h = 2166136261;
    for (let i = 0; i < data.length; i++) {
      h ^= data[i];
      h = Math.imul(h, 16777619);
    }
    return 'fb_' + (h >>> 0).toString(16);
  }

  async function ensureSeedHashes() {
    const db = Store.load();
    let changed = false;
    for (const user of db.users) {
      if (!user.passwordHash && user.plainBoot) {
        user.passwordHash = await hashPassword(user.plainBoot, user.salt);
        delete user.plainBoot;
        changed = true;
      }
    }
    if (changed) Store.save(db);
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(Store.SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const db = Store.load();
      const user = db.users.find(function (u) { return u.id === parsed.userId; });
      if (!user) return null;
      return sanitizeUser(user);
    } catch (_) {
      return null;
    }
  }

  function setSession(userId) {
    if (!userId) {
      localStorage.removeItem(Store.SESSION_KEY);
      return;
    }
    localStorage.setItem(Store.SESSION_KEY, JSON.stringify({ userId: userId, at: Date.now() }));
  }

  function sanitizeUser(u) {
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      phone: u.phone || '',
      role: u.role || 'customer',
      gstin: u.gstin || '',
      preferences: u.preferences || { defaultFit: 'Regular', defaultSize: 'M', whatsappUpdates: true },
      createdAt: u.createdAt
    };
  }

  async function signup(payload) {
    await ensureSeedHashes();
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');
    const name = String(payload.name || '').trim();
    const phone = String(payload.phone || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');
    if (!name) throw new Error('Enter your name.');

    const db = Store.load();
    if (db.users.some(function (u) { return u.email === email; })) {
      throw new Error('An account with this email already exists.');
    }

    const salt = Store.uid('salt');
    const passwordHash = await hashPassword(password, salt);
    const user = {
      id: Store.uid('usr'),
      email: email,
      salt: salt,
      passwordHash: passwordHash,
      name: name,
      phone: phone,
      role: 'customer',
      gstin: String(payload.gstin || '').trim().toUpperCase(),
      preferences: { defaultFit: 'Regular', defaultSize: 'M', whatsappUpdates: true },
      createdAt: new Date().toISOString()
    };

    Store.transact(function (draft) {
      draft.users.push(user);
    });
    setSession(user.id);
    if (global.AIELWishlist && global.AIELWishlist.mergeGuestToUser) {
      global.AIELWishlist.mergeGuestToUser(user.id);
    }
    return sanitizeUser(user);
  }

  async function login(emailInput, passwordInput) {
    await ensureSeedHashes();
    const email = String(emailInput || '').trim().toLowerCase();
    const password = String(passwordInput || '');
    const db = Store.load();
    const user = db.users.find(function (u) { return u.email === email; });
    if (!user) throw new Error('Invalid email or password.');

    const candidateHash = await hashPassword(password, user.salt);
    if (candidateHash !== user.passwordHash) throw new Error('Invalid email or password.');

    setSession(user.id);
    if (global.AIELWishlist && global.AIELWishlist.mergeGuestToUser) {
      global.AIELWishlist.mergeGuestToUser(user.id);
    }
    return sanitizeUser(user);
  }

  function logout() {
    setSession(null);
  }

  function updateProfile(updates) {
    const current = getSession();
    if (!current) throw new Error('Please sign in first.');
    const gstin = String(updates.gstin || '').trim().toUpperCase();
    if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin)) {
      throw new Error('GSTIN must be a valid 15-character Indian GSTIN.');
    }
    const updated = Store.transact(function (db) {
      const user = db.users.find(function (u) { return u.id === current.id; });
      if (!user) throw new Error('Account not found.');
      if (updates.name !== undefined) user.name = String(updates.name).trim() || user.name;
      if (updates.phone !== undefined) user.phone = String(updates.phone).trim();
      user.gstin = gstin;
      if (updates.preferences) {
        user.preferences = Object.assign({}, user.preferences || {}, updates.preferences);
      }
      user.updatedAt = new Date().toISOString();
      return sanitizeUser(user);
    });
    return updated;
  }

  function listAddresses(userId) {
    const id = userId || (getSession() && getSession().id);
    if (!id) return [];
    return Store.load().addresses.filter(function (a) { return a.userId === id; });
  }

  function saveAddress(addr) {
    const current = getSession();
    if (!current) throw new Error('Please sign in to save an address.');
    const pin = String(addr.pincode || '').trim();
    if (!/^[1-9]\d{5}$/.test(pin)) throw new Error('Enter a valid 6-digit Indian PIN code.');
    if (!String(addr.recipientName || '').trim() || !String(addr.line1 || '').trim() || !String(addr.city || '').trim()) {
      throw new Error('Recipient name, address line 1, and city are required.');
    }
    const stateObj = Store.INDIAN_STATES.find(function (s) {
      return s[0] === String(addr.stateCode) || s[1].toLowerCase() === String(addr.state || '').toLowerCase();
    });
    const stateCode = stateObj ? stateObj[0] : String(addr.stateCode || '34');
    const stateName = stateObj ? stateObj[1] : String(addr.state || 'Puducherry');

    return Store.transact(function (db) {
      const userAddrs = db.addresses.filter(function (a) { return a.userId === current.id; });
      const makeDefault = Boolean(addr.isDefault) || userAddrs.length === 0;
      if (makeDefault) {
        db.addresses.forEach(function (a) {
          if (a.userId === current.id) a.isDefault = false;
        });
      }
      if (addr.id) {
        const existing = db.addresses.find(function (a) { return a.id === addr.id && a.userId === current.id; });
        if (!existing) throw new Error('Address not found.');
        Object.assign(existing, {
          label: String(addr.label || 'Home').trim(),
          recipientName: String(addr.recipientName).trim(),
          phone: String(addr.phone || '').trim(),
          line1: String(addr.line1).trim(),
          line2: String(addr.line2 || '').trim(),
          city: String(addr.city).trim(),
          state: stateName,
          stateCode: stateCode,
          pincode: pin,
          isDefault: makeDefault
        });
        return existing;
      }
      const created = {
        id: Store.uid('addr'),
        userId: current.id,
        label: String(addr.label || 'Home').trim(),
        recipientName: String(addr.recipientName).trim(),
        phone: String(addr.phone || '').trim(),
        line1: String(addr.line1).trim(),
        line2: String(addr.line2 || '').trim(),
        city: String(addr.city).trim(),
        state: stateName,
        stateCode: stateCode,
        pincode: pin,
        isDefault: makeDefault,
        createdAt: new Date().toISOString()
      };
      db.addresses.push(created);
      return created;
    });
  }

  function deleteAddress(addressId) {
    const current = getSession();
    if (!current) throw new Error('Please sign in first.');
    Store.transact(function (db) {
      db.addresses = db.addresses.filter(function (a) {
        return !(a.id === addressId && a.userId === current.id);
      });
    });
  }

  function isAdmin() {
    const s = getSession();
    return Boolean(s && s.role === 'admin');
  }

  // Kick off seed hash preparation without blocking initial parse
  ensureSeedHashes().catch(function () {});

  global.AIELAuth = {
    ensureSeedHashes,
    getSession,
    signup,
    login,
    logout,
    updateProfile,
    listAddresses,
    saveAddress,
    deleteAddress,
    isAdmin
  };
})(window);
