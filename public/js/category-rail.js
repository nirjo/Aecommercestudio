(function () {
  'use strict';

  const CATEGORIES = [
    {
      name: 'Regular T-Shirts',
      sub: 'From ₹499',
      bg: '#D9CDFC',
      fg: '#101127',
      action: 'custom',
      plan: '0',
      icon: '<path d="m8.4 3-3.6 1.2L1 9.7l4.5 2.8 1.1-1.9v10.1h10.8V10.6l1.1 1.9L23 9.7l-3.8-5.5L15.6 3c-.8 3.9-6.4 3.9-7.2 0Z"/>',
    },
    {
      name: 'Oversized T-Shirts',
      sub: 'From ₹699',
      bg: '#FCCFB5',
      fg: '#101127',
      action: 'custom',
      plan: '1',
      icon: '<path d="M7.5 3 3 5.2 1 11.4l4.8 2 1-2.2V21h10.4v-9.8l1 2.2 4.8-2-2-6.2L16.5 3c-.8 3.2-8.2 3.2-9 0Z"/><path d="M9 11h6"/>',
    },
    {
      name: 'Acid Wash T-Shirts',
      sub: 'From ₹999',
      bg: '#C3DCF9',
      fg: '#101127',
      action: 'custom',
      plan: '2',
      icon: '<path d="m8.4 3-3.6 1.2L1 9.7l4.5 2.8 1.1-1.9v10.1h10.8V10.6l1.1 1.9L23 9.7l-3.8-5.5L15.6 3c-.8 3.9-6.4 3.9-7.2 0Z"/><path d="M8 14c2-1.5 3.5 1.5 5.5 0S16 14 16 14"/>',
    },
    {
      name: 'Polo T-Shirts',
      sub: 'Custom Collar',
      bg: '#BAF1E0',
      fg: '#101127',
      action: 'wa',
      icon: '<path d="m8.5 3-3.7 1.3L1 9.8l4.4 2.7 1.2-1.9V21h10.8V10.6l1.2 1.9L23 9.8l-3.8-5.5L15.5 3l-3.5 4.2Z"/><path d="M12 7.2V12"/><circle cx="12" cy="10" r=".6" fill="currentColor"/>',
    },
    {
      name: 'Jerseys',
      sub: 'Teams & Sports',
      bg: '#E5F7C2',
      fg: '#101127',
      action: 'wa',
      icon: '<path d="M7.5 3h9l3.5 3.2v5.1h-3V21H7v-9.7H4V6.2Z"/><path d="M9.5 3a2.5 2.5 0 0 0 5 0"/><path d="M12 10v5M10.5 11.5h3"/>',
    },
    {
      name: 'Mugs',
      sub: 'Custom Print',
      bg: '#FFD4DB',
      fg: '#101127',
      action: 'wa',
      icon: '<path d="M4 8h11v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/><path d="M15 10h2.5a2.5 2.5 0 0 1 0 5H15"/><path d="M7 4c0 1.2 1 1.2 1 2.4M11 4c0 1.2 1 1.2 1 2.4"/>',
    },
    {
      name: 'Tote Bags',
      sub: 'Canvas Print',
      bg: '#F2EFFF',
      fg: '#101127',
      action: 'wa',
      icon: '<path d="M5 8h14l-1.1 12.2a1 1 0 0 1-1 .8H7.1a1 1 0 0 1-1-.8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    },
    {
      name: 'Mobile Cases',
      sub: 'Custom Covers',
      bg: '#D6FF3C',
      fg: '#101127',
      action: 'wa',
      icon: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><rect x="8.5" y="5" width="4" height="4" rx="1"/><circle cx="12" cy="18.2" r=".7" fill="currentColor"/>',
    },
    {
      name: 'Corporate Gifts',
      sub: 'Bulk Orders',
      bg: '#101127',
      fg: '#D6FF3C',
      action: 'wa',
      icon: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13"/><path d="M12 8H8.5a2 2 0 1 1 0-4C11 4 12 8 12 8Zm0 0h3.5a2 2 0 1 0 0-4C13 4 12 8 12 8Z"/>',
    },
    {
      name: 'Visiting Cards',
      sub: 'Print Studio',
      bg: '#FFF2CC',
      fg: '#101127',
      action: 'wa',
      icon: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><circle cx="7.5" cy="11" r="1.6"/><path d="M12 9.8h6M12 13h5M5.5 15.4h13"/>',
    },
  ];

  function buildRail() {
    const shopSection = document.getElementById('shop');
    if (!shopSection || document.getElementById('aiel-categories')) return;

    const section = document.createElement('section');
    section.id = 'aiel-categories';
    section.className = 'wrap';
    section.setAttribute('role', 'region');
    section.setAttribute('aria-roledescription', 'carousel');
    section.setAttribute('aria-label', 'Shop by category');

    const itemsHtml = CATEGORIES.map((cat) => {
      const inner = `
        <span class="aiel-cat-thumb" style="--cat-bg:${cat.bg};--cat-fg:${cat.fg}" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${cat.icon}</svg>
        </span>
        <span class="aiel-cat-label">${cat.name}</span>
        <span class="aiel-cat-sub">${cat.sub}</span>`;

      if (cat.action === 'custom') {
        return `<button type="button" class="aiel-cat-card" data-custom="${cat.plan}" aria-label="${cat.name} — ${cat.sub}">${inner}</button>`;
      }
      const waText = encodeURIComponent(`Hi AIEL! I'd like to order custom ${cat.name}. Please share options and pricing.`);
      return `<a class="aiel-cat-card" href="https://wa.me/919150234277?text=${waText}" target="_blank" rel="noopener noreferrer" aria-label="${cat.name} — ${cat.sub} (opens WhatsApp)">${inner}</a>`;
    }).join('');

    section.innerHTML = `
      <div class="aiel-cat-head">
        <h2>Shop by category</h2>
        <div class="aiel-cat-nav" aria-label="Category carousel controls">
          <button type="button" class="aiel-cat-arrow" id="aielCatPrev" aria-label="Scroll categories left">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button type="button" class="aiel-cat-arrow" id="aielCatNext" aria-label="Scroll categories right">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </div>
      <div class="aiel-cat-track" id="aielCatTrack" tabindex="0" role="list" aria-label="Product categories">${itemsHtml}</div>`;

    shopSection.parentNode.insertBefore(section, shopSection);

    const track = section.querySelector('#aielCatTrack');
    const prevBtn = section.querySelector('#aielCatPrev');
    const nextBtn = section.querySelector('#aielCatNext');

    function updateArrows() {
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth - 2);
      prevBtn.disabled = track.scrollLeft <= 2;
      nextBtn.disabled = track.scrollLeft >= maxScroll;
    }

    function scrollByStep(dir) {
      const amount = Math.max(240, Math.round(track.clientWidth * 0.72));
      track.scrollBy({ left: dir * amount, behavior: 'smooth' });
    }

    prevBtn.addEventListener('click', () => scrollByStep(-1));
    nextBtn.addEventListener('click', () => scrollByStep(1));
    track.addEventListener('scroll', updateArrows, { passive: true });
    window.addEventListener('resize', updateArrows, { passive: true });

    // Keyboard arrow navigation
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        scrollByStep(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        scrollByStep(-1);
      }
    });

    // Pointer swipe/drag support for mouse & touch devices
    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let moved = false;

    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return; // use native touch inertia & scroll-snap
      isDown = true;
      moved = false;
      startX = e.clientX;
      startScroll = track.scrollLeft;
      track.classList.add('dragging');
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) moved = true;
      track.scrollLeft = startScroll - dx;
    });

    window.addEventListener('pointerup', () => {
      if (!isDown) return;
      isDown = false;
      track.classList.remove('dragging');
    });

    track.addEventListener('click', (e) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    }, true);

    updateArrows();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildRail);
  } else {
    buildRail();
  }
})();
