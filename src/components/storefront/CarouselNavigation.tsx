'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface CarouselNavigationProps {
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export default function CarouselNavigation({
  canPrev,
  canNext,
  onPrev,
  onNext,
}: CarouselNavigationProps) {
  return (
    <div className="flex items-center gap-2" aria-label="Category carousel controls">
      <button
        type="button"
        onClick={onPrev}
        disabled={!canPrev}
        aria-label="Scroll categories left"
        className="w-11 h-11 rounded-full border border-[#E5E7EB] bg-white text-[#101828] flex items-center justify-center transition-colors hover:bg-[#101828] hover:border-[#101828] hover:text-white disabled:opacity-35 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA1F7B] focus-visible:ring-offset-2 cursor-pointer"
      >
        <ChevronLeft className="w-5 h-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={!canNext}
        aria-label="Scroll categories right"
        className="w-11 h-11 rounded-full border border-[#E5E7EB] bg-white text-[#101828] flex items-center justify-center transition-colors hover:bg-[#101828] hover:border-[#101828] hover:text-white disabled:opacity-35 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA1F7B] focus-visible:ring-offset-2 cursor-pointer"
      >
        <ChevronRight className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  );
}
