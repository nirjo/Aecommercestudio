(function () {
  'use strict';

  const CATEGORIES = [
    {
      id: 'regular-tshirts',
      name: 'Regular T-Shirts',
      slug: 'regular-tshirts',
      image: '/images/categories/regular-tshirts.webp',
      altText: 'Premium regular-fit 180 GSM round-neck cotton T-shirt with minimal chest print on light grey studio background',
    },
    {
      id: 'oversized-tshirts',
      name: 'Oversized T-Shirts',
      slug: 'oversized-tshirts',
      image: '/images/categories/oversized-tshirts.webp',
      altText: 'Model wearing a heavyweight oversized streetwear cotton T-shirt with dropped shoulders and minimal graphic print',
    },
    {
      id: 'acid-wash-tshirts',
      name: 'Acid Wash T-Shirts',
      slug: 'acid-wash-tshirts',
      image: '/images/categories/acid-wash-tshirts.webp',
      altText: 'Charcoal-black 240 GSM heavyweight acid wash oversized T-shirt with vintage texture and bold back graphic',
    },
    {
      id: 'polo-tshirts',
      name: 'Polo T-Shirts',
      slug: 'polo-tshirts',
      image: '/images/categories/polo-tshirts.webp',
      altText: 'Navy-blue corporate pique polo T-shirt with structured collar, two-button placket, and small chest emblem',
    },
    {
      id: 'jerseys',
      name: 'Jerseys',
      slug: 'jerseys',
      image: '/images/categories/jerseys.webp',
      altText: 'Vibrant royal-blue and black customized polyester sports jersey with printed number 27',
    },
    {
      id: 'mugs',
      name: 'Mugs',
      slug: 'mugs',
      image: '/images/categories/mugs.webp',
      altText: 'Glossy white ceramic personalized coffee mug with colourful custom printed artwork and visible handle',
    },
    {
      id: 'tote-bags',
      name: 'Tote Bags',
      slug: 'tote-bags',
      image: '/images/categories/tote-bags.webp',
      altText: 'Natural beige cotton canvas tote bag with minimal botanical line-art print and shoulder handles',
    },
    {
      id: 'mobile-cases',
      name: 'Mobile Cases',
      slug: 'mobile-cases',
      image: '/images/categories/mobile-cases.webp',
      altText: 'Three customized smartphone back cases with modern matte and glossy printed designs and camera cutouts',
    },
    {
      id: 'corporate-gifts',
      name: 'Corporate Gifts',
      slug: 'corporate-gifts',
      image: '/images/categories/corporate-gifts.webp',
      altText: 'Corporate employee welcome gift box featuring notebook, metal bottle, pen, mug, and keychain',
    },
    {
      id: 'visiting-cards',
      name: 'Visiting Cards',
      slug: 'visiting-cards',
      image: '/images/categories/visiting-cards.webp',
      altText: 'Stack of thick matte-finish visiting cards in black, white, and magenta branding on light grey background',
    },
  ];

  function renderDirectory(grid) {
    const details = {
      'regular-tshirts': 'Choose your size, colour and print placement.',
      'oversized-tshirts': 'Tell us your preferred colour, size and front or back design.',
      'acid-wash-tshirts': 'Choose a washed finish and share your artwork size.',
      'polo-tshirts': 'Share your team size, polo colours and logo placement.',
      jerseys: 'Send your team colours, player names, numbers and sizes.',
      mugs: 'Choose a photo, message or logo for your mug.',
      'tote-bags': 'Tell us your bag size, quantity and design.',
      'mobile-cases': 'Include your exact phone model and preferred artwork.',
      'corporate-gifts': 'Share your budget per kit, quantity and event date.',
      'visiting-cards': 'Tell us the quantity, finish and whether to print both sides.'
    };
    const slug = new URLSearchParams(location.search).get('category');
    const selected = CATEGORIES.find(cat => cat.slug === slug);
    if (selected) {
      document.title = selected.name + ' | AIEL Studio';
      const message = encodeURIComponent('Hi AIEL! Please share options and pricing for ' + selected.name + '.');
      document.getElementById('selection').innerHTML = `
        <img src="${selected.image}" alt="${selected.altText}" width="360" height="360">
        <div><a href="/categories.html">All categories</a>
        <h2>${selected.name}</h2><p>${details[selected.slug]}</p>
        <a class="cta" href="https://wa.me/919150234277?text=${message}" target="_blank" rel="noopener noreferrer">Ask on WhatsApp ↗</a>
        ${CATEGORIES.indexOf(selected) < 3 ? '<a class="packages" href="/#shop">See print packages</a>' : ''}</div>`;
    }
    grid.innerHTML = CATEGORIES.map(cat => `
      <a href="/categories.html?category=${cat.slug}" ${selected === cat ? 'aria-current="page"' : ''}>
        <img src="${cat.image}" width="280" height="280" alt="" loading="lazy">
        ${cat.name}
      </a>`).join('');
  }

  function buildRail() {
    const grid = document.getElementById('category-directory');
    if (grid) return renderDirectory(grid);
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

      return `<a href="/categories.html?category=${cat.slug}" class="aiel-cat-card${isActive ? ' is-active' : ''}" data-cat-slug="${cat.slug}" aria-label="${cat.name}">${inner}</a>`;
    }).join('');

    section.innerHTML = `
      <div class="aiel-cat-head">
        <div>
          <h2>Shop by Category</h2>
          <p class="aiel-cat-subtitle">Find your favourite product. Make it uniquely yours.</p>
        </div>
        <div class="aiel-cat-actions">
          <a class="aiel-cat-viewall" href="/categories.html">View All Categories</a>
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
      <div class="aiel-cat-track" id="aielCatTrack" tabindex="0" role="group" aria-label="Product categories">${itemsHtml}</div>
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
