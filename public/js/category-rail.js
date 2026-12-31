(function () {
  'use strict';

  const CATEGORIES = [
    {
      id: 'regular-tshirts',
      name: 'Regular T-Shirts',
      slug: 'regular-tshirts',
      image: '/images/categories/regular-tshirts.webp',
      altText: 'Premium regular-fit 180 GSM round-neck cotton T-shirt with minimal chest print on light grey studio background',
      action: 'custom',
      plan: '0',
    },
    {
      id: 'oversized-tshirts',
      name: 'Oversized T-Shirts',
      slug: 'oversized-tshirts',
      image: '/images/categories/oversized-tshirts.webp',
      altText: 'Model wearing a heavyweight oversized streetwear cotton T-shirt with dropped shoulders and minimal graphic print',
      action: 'custom',
      plan: '1',
    },
    {
      id: 'acid-wash-tshirts',
      name: 'Acid Wash T-Shirts',
      slug: 'acid-wash-tshirts',
      image: '/images/categories/acid-wash-tshirts.webp',
      altText: 'Charcoal-black 240 GSM heavyweight acid wash oversized T-shirt with vintage texture and bold back graphic',
      action: 'custom',
      plan: '2',
    },
    {
      id: 'polo-tshirts',
      name: 'Polo T-Shirts',
      slug: 'polo-tshirts',
      image: '/images/categories/polo-tshirts.webp',
      altText: 'Navy-blue corporate pique polo T-shirt with structured collar, two-button placket, and small chest emblem',
      action: 'wa',
    },
    {
      id: 'jerseys',
      name: 'Jerseys',
      slug: 'jerseys',
      image: '/images/categories/jerseys.webp',
      altText: 'Vibrant royal-blue and black customized polyester sports jersey with printed number 27',
      action: 'wa',
    },
    {
      id: 'mugs',
      name: 'Mugs',
      slug: 'mugs',
      image: '/images/categories/mugs.webp',
      altText: 'Glossy white ceramic personalized coffee mug with colourful custom printed artwork and visible handle',
      action: 'wa',
    },
    {
      id: 'tote-bags',
      name: 'Tote Bags',
      slug: 'tote-bags',
      image: '/images/categories/tote-bags.webp',
      altText: 'Natural beige cotton canvas tote bag with minimal botanical line-art print and shoulder handles',
      action: 'wa',
    },
    {
      id: 'mobile-cases',
      name: 'Mobile Cases',
      slug: 'mobile-cases',
      image: '/images/categories/mobile-cases.webp',
      altText: 'Three customized smartphone back cases with modern matte and glossy printed designs and camera cutouts',
      action: 'wa',
    },
    {
      id: 'corporate-gifts',
      name: 'Corporate Gifts',
      slug: 'corporate-gifts',
      image: '/images/categories/corporate-gifts.webp',
      altText: 'Corporate employee welcome gift box featuring notebook, metal bottle, pen, mug, and keychain',
      action: 'wa',
    },
    {
      id: 'visiting-cards',
      name: 'Visiting Cards',
      slug: 'visiting-cards',
      image: '/images/categories/visiting-cards.webp',
      altText: 'Stack of thick matte-finish visiting cards in black, white, and magenta branding on light grey background',
      action: 'wa',
    },
  ];

  function buildRail() {
    const shopSection = document.getElementById('shop');
    if (!shopSection || document.getElementById('aiel-categories')) return;

    const currentCat = new URLSearchParams(window.location.search).get('category') || '';

    const section = document.createElement('section');
    section.id = 'aiel-categories';
    section.className = 'wrap';
    section.setAttribute('role', 'region');
    section.setAttribute('aria-roledescription', 'carousel');
    section.setAttribute('aria-label', 'Shop by Category');

    const itemsHtml = CATEGORIES.map((cat, idx) => {
      const isActive = currentCat === cat.slug;
      const loadingAttr = idx < 4 ? 'eager' : 'lazy';
      const inner = `
        <span class="aiel-cat-thumb is-loading">
          <img src="${cat.image}" alt="${cat.altText}" width="280" height="280" loading="${loadingAttr}" decoding="async">
        </span>
        <span class="aiel-cat-label">${cat.name}</span>`;

      if (cat.action === 'custom') {
        return `<a href="?category=${cat.slug}#shop" class="aiel-cat-card${isActive ? ' is-active' : ''}" role="listitem" data-cat-slug="${cat.slug}" data-custom="${cat.plan}" aria-label="${cat.name}">${inner}</a>`;
      }
      const waText = encodeURIComponent(`Hi AIEL! I'd like to order custom ${cat.name}. Please share options and pricing.`);
      return `<a class="aiel-cat-card${isActive ? ' is-active' : ''}" role="listitem" data-cat-slug="${cat.slug}" href="https://wa.me/919150234277?text=${waText}" target="_blank" rel="noopener noreferrer" aria-label="${cat.name} (opens WhatsApp)">${inner}</a>`;
    }).join('');

    section.innerHTML = `
      <div class="aiel-cat-head">
        <div>
          <h2>Shop by Category</h2>
          <p class="aiel-cat-subtitle">Find your favourite product. Make it uniquely yours.</p>
        </div>
        <div class="aiel-cat-actions">
          <a class="aiel-cat-viewall" href="#shop">View All Categories</a>
          <div class="aiel-cat-nav" aria-label="Category carousel controls">
            <button type="button" class="aiel-cat-arrow" id="aielCatPrev" aria-label="Scroll categories left">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <button type="button" class="aiel-cat-arrow" id="aielCatNext" aria-label="Scroll categories right">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
            </button>
          </div>
        </div>
      </div>
      <div class="aiel-cat-track" id="aielCatTrack" tabindex="0" role="list" aria-label="Product categories">${itemsHtml}</div>
      <div class="aiel-cat-progress" aria-hidden="true"><div class="aiel-cat-progress-bar" id="aielCatProgress"></div></div>`;

    shopSection.parentNode.insertBefore(section, shopSection);

    // Clear loading shimmer once image loads or gracefully handle failure
    section.querySelectorAll('.aiel-cat-thumb img').forEach((img) => {
      const wrap = img.parentElement;
      if (img.complete && img.naturalWidth > 0) {
        wrap.classList.remove('is-loading');
        return;
      }
      img.addEventListener('load', () => wrap.classList.remove('is-loading'));
      img.addEventListener('error', () => {
        wrap.classList.remove('is-loading');
        img.style.visibility = 'hidden';
      });
    });

    const track = section.querySelector('#aielCatTrack');
    const prevBtn = section.querySelector('#aielCatPrev');
    const nextBtn = section.querySelector('#aielCatNext');
    const progressBar = section.querySelector('#aielCatProgress');

    function updateScrollUI() {
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      prevBtn.disabled = track.scrollLeft <= 4;
      nextBtn.disabled = track.scrollLeft >= maxScroll - 4;
      if (progressBar) {
        const pct = maxScroll > 0 ? Math.min(100, Math.round((track.scrollLeft / maxScroll) * 100)) : 100;
        progressBar.style.width = `${Math.max(22, pct)}%`;
      }
    }

    function scrollByStep(dir) {
      const amount = Math.max(240, Math.round(track.clientWidth * 0.72));
      track.scrollBy({ left: dir * amount, behavior: 'smooth' });
    }

    prevBtn.addEventListener('click', () => scrollByStep(-1));
    nextBtn.addEventListener('click', () => scrollByStep(1));
    track.addEventListener('scroll', updateScrollUI, { passive: true });
    window.addEventListener('resize', updateScrollUI, { passive: true });

    // Highlight active category & preserve browser history on click
    track.addEventListener('click', (e) => {
      const card = e.target.closest('.aiel-cat-card[data-cat-slug]');
      if (!card || card.getAttribute('target') === '_blank') return;
      const slug = card.dataset.catSlug;
      track.querySelectorAll('.aiel-cat-card').forEach((c) => c.classList.toggle('is-active', c.dataset.catSlug === slug));
      try {
        const u = new URL(window.location.href);
        u.searchParams.set('category', slug);
        window.history.pushState({ category: slug }, '', u.toString());
      } catch (_) {}
    });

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

    // Mouse drag support (touch uses native scroll-snap momentum)
    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let moved = false;

    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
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

    updateScrollUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildRail);
  } else {
    buildRail();
  }
})();
