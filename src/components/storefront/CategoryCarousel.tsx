'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SHOP_CATEGORIES, type StoreCategory } from '@/config/categories';
import CategoryThumbnail from './CategoryThumbnail';
import CarouselNavigation from './CarouselNavigation';

interface CategoryCarouselProps {
  categories?: StoreCategory[];
  activeSlug?: string;
  onSelectCategory?: (category: StoreCategory) => void;
  viewAllHref?: string;
}

export default function CategoryCarousel({
  categories = SHOP_CATEGORIES,
  activeSlug,
  onSelectCategory,
  viewAllHref = '/#shop',
}: CategoryCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);
  const [progress, setProgress] = useState(0);
  const dragState = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });

  const activeCategories = categories
    .filter((c) => c.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft < maxScroll - 4);
    setProgress(maxScroll > 0 ? Math.min(100, Math.round((el.scrollLeft / maxScroll) * 100)) : 100);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState, { passive: true });
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState]);

  const scrollByDirection = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const amount = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * amount, behavior: 'smooth' });
  };

  return (
    <section
      id="shop-by-category"
      aria-roledescription="carousel"
      aria-label="Shop by Category"
      className="w-full bg-white py-8 sm:py-10 md:py-12"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5 sm:mb-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
              Shop by Category
            </h2>
            <p className="text-sm text-[#4B5563] mt-1">
              Find your favourite product. Make it uniquely yours.
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-4">
            <a
              href={viewAllHref}
              className="text-sm font-semibold text-[#CA1F7B] hover:text-[#101828] underline-offset-4 hover:underline whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA1F7B] rounded"
            >
              View All Categories
            </a>
            {(canPrev || canNext) && (
              <div className="hidden md:block">
                <CarouselNavigation
                  canPrev={canPrev}
                  canNext={canNext}
                  onPrev={() => scrollByDirection(-1)}
                  onNext={() => scrollByDirection(1)}
                />
              </div>
            )}
          </div>
        </div>

        <div
          ref={trackRef}
          tabIndex={0}
          role="list"
          aria-label="Product categories"
          onScroll={updateScrollState}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              scrollByDirection(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              scrollByDirection(-1);
            }
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'touch' || !trackRef.current) return;
            dragState.current = {
              active: true,
              startX: e.clientX,
              scrollLeft: trackRef.current.scrollLeft,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            if (!dragState.current.active || !trackRef.current) return;
            const dx = e.clientX - dragState.current.startX;
            if (Math.abs(dx) > 6) dragState.current.moved = true;
            trackRef.current.scrollLeft = dragState.current.scrollLeft - dx;
          }}
          onPointerUp={() => {
            dragState.current.active = false;
          }}
          onPointerLeave={() => {
            dragState.current.active = false;
          }}
          onClickCapture={(e) => {
            if (dragState.current.moved) {
              e.preventDefault();
              e.stopPropagation();
              dragState.current.moved = false;
            }
          }}
          className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-3 cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA1F7B] rounded-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {activeCategories.map((cat, idx) => (
            <div key={cat.id} role="listitem">
              <CategoryThumbnail
                category={cat}
                active={activeSlug === cat.slug}
                priority={idx < 4}
                onSelect={onSelectCategory}
              />
            </div>
          ))}
        </div>

        {(canPrev || canNext) && (
          <div className="mt-2 h-1 w-full max-w-[160px] mx-auto bg-[#F7F8FA] rounded-full overflow-hidden md:hidden" aria-hidden="true">
            <div
              className="h-full bg-[#CA1F7B] rounded-full transition-[width] duration-150"
              style={{ width: `${Math.max(22, progress)}%` }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
